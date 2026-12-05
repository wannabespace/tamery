import process from 'node:process'

import { forwarding } from '@tamery/connection/forwarding'
import { queryLayer } from '@tamery/connection/queries/executors'
import { ORIGINS } from '@tamery/shared/net/origins'
import { serveRpc } from '@tamery/shared/rpc/server'
import { jsonLogger } from '@tamery/shared/telemetry/sanitize-log'
import { Layer, Logger, ManagedRuntime } from 'effect'
import { Hono } from 'hono'
import { cors } from 'hono/cors'

import { ApiClient } from './api-client'
import { env, nodeEnv } from './env'
import { proxyHandlers } from './handlers'
import { handleLegacyRpc } from './legacy-deprecated'
import { guardedForwarding } from './public-host'
import { isWebOrigin } from './rpc/middleware-live'
import { makeRpcHandler } from './rpc/server'
import { ShareRows } from './share-rows'

forwarding.use(guardedForwarding)

// WARN(contract): One runtime for the query rpcs and share reads, as they find each other's transactions, queries and driver pools only here.
const runtime = ManagedRuntime.make(
  proxyHandlers.pipe(
    Layer.provideMerge(Layer.mergeAll(ApiClient.layer, ShareRows.layer)),
    Layer.provideMerge(queryLayer),
    Layer.provideMerge(Logger.layer([jsonLogger(nodeEnv !== 'production')]))
  )
)
const handlers = await runtime.context()
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void runtime.dispose().finally(() => process.exit(0))
  })
}
const rpc = makeRpcHandler(handlers)

const app = new Hono()
  .use(
    cors({
      credentials: true,
      origin: (origin) =>
        isWebOrigin(origin) || origin === ORIGINS.share ? origin : null,
    })
  )
  .get('/', (c) => c.redirect(env.MAIN_URL))
  .all('/rpc/*', (c) =>
    serveRpc(c.req.raw, {
      effect: rpc.handler,
      // WARN(deprecated): 0.x clients' legacy oRPC; remove after 2027-01.
      legacy: (request) => handleLegacyRpc(request, handlers),
    })
  )

export default {
  fetch: app.fetch,
  // WARN(engine): Bun's 10s default cuts off any longer query, and 255 is Bun's max.
  idleTimeout: 255,
  port: Number(process.env.PORT || 3004),
}
