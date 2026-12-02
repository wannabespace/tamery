import process from 'node:process'

import { ORPCError } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { forwarding } from '@tamery/connection/forwarding'
import { queryLayer } from '@tamery/connection/queries/executors'
import { querySerializer } from '@tamery/query-proxy/serializer'
import { ORIGINS } from '@tamery/shared/origins'
import { jsonLogger, redactSecrets } from '@tamery/shared/sanitize-log'
import { procedureSpan, tracerLayer } from '@tamery/shared/tracing'
import { Context, Effect, Layer, Logger, ManagedRuntime, Tracer } from 'effect'
import { Hono } from 'hono'
import { cors } from 'hono/cors'

import { ApiClient } from './api-client'
import { env, nodeEnv } from './env'
import { isWebOrigin } from './orpc'
import { createContext } from './orpc/context'
import { router } from './orpc/routers'
import { guardedForwarding } from './public-host'
import { logRequests } from './request-log'
import { ShareRows } from './share-rows'
import type { AppVariables } from './variables'

forwarding.use(guardedForwarding)

// WARN(contract): One runtime for the query router and share reads, as they find each other's transactions, queries and driver pools only here.
const runtime = ManagedRuntime.make(
  Layer.mergeAll(ApiClient.layer, ShareRows.layer).pipe(
    Layer.provideMerge(queryLayer),
    Layer.provideMerge(Logger.layer([jsonLogger(nodeEnv !== 'production')])),
    Layer.provideMerge(tracerLayer('proxy'))
  )
)
const services = await runtime.context()

const handler = new RPCHandler(router, {
  clientInterceptors: [
    ({ next, ...options }) =>
      runtime.runPromise(
        procedureSpan(options.path, options.context.headers, (span) =>
          next({
            ...options,
            context: {
              ...options.context,
              'effect/context': Context.add(
                options.context['effect/context'],
                Tracer.ParentSpan,
                span
              ),
            },
          })
        )
      ),
  ],
  interceptors: [
    async (options) => {
      try {
        return await options.next()
      } catch (error) {
        options.context.addLogData({
          code: error instanceof ORPCError ? error.code : undefined,
          error: {
            cause: error instanceof Error ? error.cause : undefined,
            message: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined,
            type:
              error instanceof Error ? error.constructor.name : typeof error,
          },
        })

        if (error instanceof ORPCError) {
          throw error
        }

        if (error instanceof Error) {
          throw new ORPCError('INTERNAL_SERVER_ERROR', {
            cause: error,
            message: redactSecrets(error.message),
          })
        }

        throw error
      }
    },
  ],
  serializer: querySerializer,
})

const app = new Hono<{
  Variables: AppVariables
}>()
  .use(
    cors({
      credentials: true,
      origin: (origin) =>
        isWebOrigin(origin) || origin === ORIGINS.share ? origin : null,
    })
  )
  .get('/', (c) => c.redirect(env.MAIN_URL))
  .use(
    '*',
    logRequests((failed, info) =>
      runtime.runSync(
        (failed ? Effect.logError : Effect.logInfo)('request').pipe(
          Effect.annotateLogs(info)
        )
      )
    )
  )
  .use('/rpc/*', async (c, next) => {
    const { matched, response } = await handler.handle(c.req.raw.clone(), {
      context: createContext(c, services),
      prefix: '/rpc',
    })

    if (matched) {
      return c.newResponse(response.body, response)
    }

    return next()
  })

export default {
  fetch: app.fetch,
  // WARN(engine): Bun's 10s default cuts off any longer query, and 255 is Bun's max.
  idleTimeout: 255,
  port: Number(process.env.PORT || 3004),
}
