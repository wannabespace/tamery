import { log } from '@clack/prompts'
import { ORPCError } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { querySerializer } from '@tamery/query-proxy/serializer'
import { LOOPBACK_HOST, MACHINE_RPC_PATH } from '@tamery/shared/ports'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'
import { serve } from 'srvx'

import { env } from '../env'
import { causedBy, ListenFailed } from '../errors'
import { answerVaultFailures } from './errors'
import type { createRouter, MachineServices } from './router'

/** WARN(engine): Bun's maximum, since its 10 s default cuts off any query that runs longer. */
const IDLE_TIMEOUT_S = 255

const PREFLIGHT_HEADERS = {
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST',
  'access-control-allow-private-network': 'true',
  'access-control-max-age': '600',
}

let lastRefused: string | null = null

const refuse = (status: number, reason: string) => {
  if (reason !== lastRefused) {
    lastRefused = reason
    log.warn(reason)
  }
  return new Response(reason, { status })
}

export const serveMachine = Effect.fn(function* serveMachine({
  port,
  publicUrl,
  router,
}: {
  port: number
  publicUrl: URL | null
  router: ReturnType<typeof createRouter>
}) {
  const services = yield* Effect.context<MachineServices>()
  const webOrigin = new URL(env.WEB_URL).origin
  const handler = new RPCHandler(router, {
    interceptors: [
      async ({ next }) => {
        try {
          return await next()
        } catch (error) {
          if (error instanceof ORPCError) {
            throw error
          }
          throw new ORPCError('INTERNAL_SERVER_ERROR', {
            cause: error,
            message: redactSecrets(toError(error).message),
          })
        }
      },
    ],
    serializer: querySerializer,
  })

  const server = serve({
    bun: { idleTimeout: IDLE_TIMEOUT_S },
    fetch: async (request) => {
      const host = request.headers.get('host') ?? ''
      const isPublic = publicUrl !== null && host === publicUrl.host
      if (!isPublic && !LOOPBACK_HOST.test(host)) {
        return refuse(
          421,
          `Refused a request for ${host}. To reach the machine there, start it with --public-url https://${host}.`
        )
      }
      // WARN(security): A request with no Origin is not a browser's, and the browser secret still gates it.
      const origin = request.headers.get('origin')
      if (origin !== null && origin !== webOrigin) {
        return refuse(
          403,
          `Refused a request from ${origin}: only ${webOrigin} may use the machine.`
        )
      }
      const cors: Record<string, string> = origin
        ? { 'access-control-allow-origin': origin, vary: 'origin' }
        : {}
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          headers: { ...cors, ...PREFLIGHT_HEADERS },
          status: 204,
        })
      }
      const { matched, response } = await handler.handle(request, {
        context: {
          authorization: request.headers.get('authorization'),
          'effect/context': services,
          'effect/wrap': answerVaultFailures,
          // WARN(security): Never built from the Host header, whose port a relay on another loopback port picks.
          origin: isPublic ? publicUrl.origin : `http://127.0.0.1:${getPort()}`,
        },
        prefix: MACHINE_RPC_PATH,
      })
      const answer = matched
        ? response
        : new Response('Not found', { status: 404 })
      for (const [name, value] of Object.entries(cors)) {
        answer.headers.set(name, value)
      }
      return answer
    },
    gracefulShutdown: false,
    hostname: '127.0.0.1',
    manual: true,
    port,
    silent: true,
  })
  const getPort = () => {
    if (!server.url) {
      throw new Error('The machine is not listening.')
    }
    return Number(new URL(server.url).port)
  }
  yield* Effect.acquireRelease(
    Effect.tryPromise({
      catch: causedBy(ListenFailed),
      try: async () => {
        await server.serve()
      },
    }),
    () => Effect.promise(() => server.close(true))
  )
  return { port: getPort() }
})
