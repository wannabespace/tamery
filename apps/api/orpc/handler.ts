import {
  onAsyncIteratorObjectError,
  ORPCError,
  ValidationError,
} from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { Effect } from 'effect'
import type { Context as HonoContext } from 'hono'

import { createContext } from '~/orpc/context'
import { ERROR_STATUS, toORPCError } from '~/orpc/errors'
import { router } from '~/orpc/routers'
import { runtime } from '~/runtime'
import type { AppVariables } from '~/variables'

const errorLogData = (error: unknown) => ({
  cause: error instanceof Error ? error.cause : undefined,
  message: error instanceof Error ? error.message : String(error),
  stack: error instanceof Error ? error.stack : undefined,
  type: error instanceof Error ? error.constructor.name : typeof error,
})

const handler = new RPCHandler(router, {
  errorStatusMap: ERROR_STATUS,
  // WARN(engine): `interceptors` never sees a stream's errors: they throw after the response is sent.
  clientInterceptors: [
    onAsyncIteratorObjectError((thrown, { path }) => {
      if (!(thrown instanceof ORPCError)) {
        runtime.runSync(
          Effect.logError('stream failed').pipe(
            Effect.annotateLogs({
              error: errorLogData(thrown),
              path: path.join('/'),
            })
          )
        )
      }
    }),
  ],
  interceptors: [
    async ({ next, context, request }) => {
      try {
        return await next()
      } catch (error) {
        if (request.signal?.aborted) {
          throw new ORPCError('CLIENT_CLOSED_REQUEST')
        }

        context.addLogData({ error: errorLogData(error) })

        if (error instanceof ORPCError) {
          if (error.cause instanceof ValidationError) {
            const message = error.cause.issues
              .map((issue) =>
                issue.path
                  ? `${issue.path.join('.')}: ${issue.message.toLowerCase()}`
                  : issue.message
              )
              .join(', ')

            throw new ORPCError('BAD_REQUEST', { message })
          }

          throw error
        }

        throw (
          toORPCError(error) ??
          new ORPCError('INTERNAL_SERVER_ERROR', {
            message: 'An unexpected error occurred',
          })
        )
      }
    },
    // WARN(engine): oRPC's decoder rejects webhook senders' JSON, so webhook procedures verify the raw \`context.request\` body.
    ({ next, ...options }) =>
      options.path[0] === 'webhooks'
        ? next({ ...options, decodeInput: () => Promise.resolve() })
        : next(),
  ],
})

/** WARN(contract): Serves app, desktop and CLI versions from before Effect RPC; new procedures go to `RPC_PATH` only. */
export const handleLegacyRpc = async (
  c: HonoContext<{ Variables: AppVariables }>
) => {
  const { matched, response } = await handler.handle(c.req.raw.clone(), {
    context: createContext(c),
    prefix: '/rpc',
  })

  return matched ? c.newResponse(response.body, response) : c.notFound()
}
