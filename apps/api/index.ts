import process from 'node:process'

import { isDevelopmentOrigin, ORIGINS } from '@tamery/shared/net/origins'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { serveRpc } from '@tamery/shared/rpc/server'
import { sanitizeLogData } from '@tamery/shared/telemetry/sanitize-log'
import { Context, Effect } from 'effect'
import { Hono } from 'hono'
import { cors } from 'hono/cors'

import { handleAuth } from '~/auth/auth'
import { handleLegacyRpc } from '~/orpc-deprecated/handler'
import { BackgroundWork } from '~/platform/background'
import { ApiConfig } from '~/platform/config'
import { Emails } from '~/platform/emails'
import { shutdown } from '~/platform/shutdown'
import { attachmentsRouter } from '~/routers/attachments'
import { healthRouter } from '~/routers/health'
import { mcpServersRouter } from '~/routers/mcp-servers'
import { webhooksRouter } from '~/routers/webhooks'
import { rpc } from '~/rpc/server'
import { runtime, services } from '~/runtime'
import type { AppVariables } from '~/variables'

const emails = Context.get(services, Emails)
const config = Context.get(services, ApiConfig)
const background = Context.get(services, BackgroundWork)

const isTrustedOrigin = (origin: string) =>
  origin === ORIGINS.site ||
  origin === ORIGINS.web ||
  (config.NODE_ENV === 'development' && isDevelopmentOrigin(origin))

const app = new Hono<{
  Variables: AppVariables
}>()
  .use(
    cors({
      credentials: true,
      origin: (origin) => (isTrustedOrigin(origin) ? origin : null),
    })
  )
  .get('/', (c) => c.redirect(config.MAIN_URL))
  .use('*', async (c, next) => {
    const startTime = Date.now()
    c.set('logEvent', {})

    // oxlint-disable-next-line node/callback-return -- logging runs after the downstream handlers
    await next()

    const { status } = c.res
    const { method } = c.req
    const path = new URL(c.req.url).pathname
    if (path === `${RPC_PATH}/` && status === 200) {
      return
    }
    const userAgent = c.req.header('User-Agent')
    const version = c.req.header('x-app-version')
    const logEvent = c.get('logEvent') || {}

    if (!logEvent.userId && c.req.header('user-id')) {
      logEvent.userId = c.req.header('user-id')
    }

    const logInfo = {
      duration: `${Date.now() - startTime}ms`,
      method,
      path,
      status,
      ...(version ? { version } : {}),
      ...(userAgent ? { userAgent } : {}),
      ...sanitizeLogData(logEvent),
    }

    if (status >= 500) {
      runtime.runSync(
        background.fork(
          emails.alert({
            service: 'API',
            // WARN(security): Path only: a query can carry a credential, such as an attachment link's signature.
            subject: `${status} ${method} ${path}`,
            text: JSON.stringify(logInfo, null, 2),
          })
        )
      )
    }

    runtime.runSync(
      (status >= 500 ? Effect.logError : Effect.logInfo)('request').pipe(
        Effect.annotateLogs(logInfo)
      )
    )
  })
  .on(['GET', 'POST'], '/auth/*', (c) => {
    const req = c.req.raw

    // WARN(engine): Better Auth checks the origin of cookie requests only, and `x-desktop` needs a preflight CORS refuses.
    const passesAsDesktop =
      !req.headers.get('origin') &&
      (!req.headers.has('cookie') || req.headers.get('x-desktop') === 'true')

    if (passesAsDesktop) {
      req.headers.set('origin', 'file://')
    }

    return handleAuth(req)
  })
  .route('/rpc/webhooks', webhooksRouter)
  .use('/rpc/*', async (c, next) => {
    const origin = c.req.header('origin')
    if (
      origin &&
      c.req.header('cookie') &&
      !isTrustedOrigin(origin) &&
      c.req.header('x-desktop') !== 'true'
    ) {
      return c.text('Forbidden', 403)
    }

    return await next()
  })
  .all('/rpc/*', (c) =>
    serveRpc(c.req.raw, {
      effect: rpc.handler,
      // WARN(deprecated): 0.x clients' legacy oRPC; remove after 2027-01.
      legacy: () => handleLegacyRpc(c),
    })
  )
  .route('/attachments', attachmentsRouter)
  .route('/health', healthRouter)
  .route('/mcp-servers', mcpServersRouter)

process.once('SIGTERM', shutdown)

export default {
  fetch: app.fetch,
  // WARN(engine): Bun's 10s default closes streams between their 15s heartbeats (`heartbeat`).
  idleTimeout: 60,
  port: Number(process.env.PORT || 3000),
}
