import { log } from '@clack/prompts'
import type { QueryServices } from '@tamery/connection/queries/executors'
import { InternalError, Unauthorized } from '@tamery/shared/errors/http'
import { machineLink } from '@tamery/shared/machine-link'
import { LOOPBACK_HOST, RPC_PATH } from '@tamery/shared/net/ports'
import { VERSION_HEADER } from '@tamery/shared/rpc'
import {
  heartbeat,
  httpRequestHeaders,
  serveRpc,
} from '@tamery/shared/rpc/server'
import { redactSecrets } from '@tamery/shared/telemetry/sanitize-log'
import { toError } from '@tamery/shared/utils'
import { Context, Effect, Layer } from 'effect'
import { HttpRouter } from 'effect/http'
import { RpcSerialization, RpcServer } from 'effect/rpc'
import { serve } from 'srvx'

import type { Analytics } from '../analytics'
import type { Api } from '../api'
import { env } from '../env'
import { causedBy, ListenFailed } from '../errors'
import type { Updates } from '../update-check'
import type { Connections } from './connections'
import type { Approver, MachineAgents } from './handlers'
import { machineHandlers, ThisMachine } from './handlers'
import { handleLegacyRpc } from './legacy-deprecated'
import { Browser, LinkSession, Paired, Unexpected } from './middleware'
import { pairings } from './pairings'
import { MachineRpcs, TEAMMATE_RPCS } from './rpcs'

export type MachineServices =
  | Analytics
  | Api
  | Connections
  | QueryServices
  | Updates

/** WARN(engine): Bun's maximum, since its 10 s default cuts off any query that runs longer. */
const IDLE_TIMEOUT_S = 255

const PREFLIGHT_HEADERS = {
  'access-control-allow-headers': `authorization, content-type, ${VERSION_HEADER}`,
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

const pairedLayer = (isLinked: boolean) =>
  Layer.succeed(Paired, (effect, { rpc }) =>
    Effect.gen(function* checkPairing() {
      const headers = yield* httpRequestHeaders
      const browser = pairings.authenticate(headers.get('authorization'))
      if (!browser) {
        return yield* new Unauthorized({
          message: 'This browser is not paired with the machine.',
        })
      }
      if (browser.teammate && !(isLinked && TEAMMATE_RPCS.has(rpc._tag))) {
        return yield* new Unauthorized({
          message: 'A teammate can only run queries through this computer.',
        })
      }
      return yield* Effect.provideService(effect, Browser, browser)
    })
  )

const unexpectedLayer = Layer.succeed(Unexpected, (effect) =>
  Effect.catchDefect(effect, (defect) =>
    Effect.andThen(
      Effect.sync(() => log.error(redactSecrets(toError(defect).message))),
      Effect.fail(new InternalError())
    )
  )
)

export const serveMachine = Effect.fn(function* serveMachine({
  linkKey,
  machine,
  port,
  publicUrl,
}: {
  linkKey: string | null
  machine: {
    agents: MachineAgents | null
    approver: Approver
    id: string
    name: string
    userId: string
  }
  port: number
  publicUrl: URL | null
}) {
  const services = yield* Effect.context<MachineServices>()
  const webOrigin = new URL(env.WEB_URL).origin
  const makeRpcHandler = Effect.fn(function* makeRpcHandler(
    thisMachine: typeof ThisMachine.Service
  ) {
    const handlers = yield* Layer.build(
      machineHandlers.pipe(
        Layer.provide(Layer.succeed(ThisMachine, thisMachine)),
        Layer.provide(Layer.succeedContext(services))
      )
    )
    const { dispose, handler } = HttpRouter.toWebHandler(
      RpcServer.layerHttp({
        group: MachineRpcs,
        path: `${RPC_PATH}/`,
        protocol: 'http',
      }).pipe(
        Layer.provide(heartbeat()),
        Layer.provide([
          Layer.succeedContext(handlers),
          pairedLayer(thisMachine.linkKey !== null),
          unexpectedLayer,
          RpcSerialization.layerNdjson,
        ])
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))
    return { handler, handlers }
  })
  const direct = yield* makeRpcHandler({
    ...machine,
    linkKey: null,
    // WARN(security): `host` is the request's own, already checked below to be loopback or the public URL; the loopback origin takes the port this server listens on.
    origin: (host) =>
      publicUrl !== null && host === publicUrl.host
        ? publicUrl.origin
        : `http://127.0.0.1:${getPort()}`,
  })
  // WARN(security): The link gets its own handler, never the HTTP server's: no Host, path or legacy oRPC request passes as linked.
  const link =
    linkKey === null
      ? null
      : yield* makeRpcHandler({
          ...machine,
          linkKey,
          origin: () => machineLink.origin(machine.id),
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
      const answer = await serveRpc(request, {
        effect: direct.handler,
        // WARN(deprecated): 0.x apps' legacy oRPC; remove after 2027-01.
        legacy: (legacy) => handleLegacyRpc(legacy, direct.handlers),
      })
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
  return {
    answerLink:
      link &&
      ((request: Request, session: string) =>
        link.handler(request, Context.make(LinkSession, session))),
    port: getPort(),
  }
})
