import { redactSecrets } from '@tamery/shared/sanitize-log'
import type { MiddlewareHandler } from 'hono'

import type { AppVariables } from './variables'

export const logRequests =
  (
    log: (failed: boolean, info: Record<string, unknown>) => void
  ): MiddlewareHandler<{ Variables: AppVariables }> =>
  async (c, next) => {
    const startTime = Date.now()
    c.set('logEvent', {})

    // oxlint-disable-next-line node/callback-return -- logging runs after the downstream handlers, so next() is awaited, not returned
    await next()

    const { status } = c.res
    const path = new URL(c.req.url).pathname
    const userAgent = c.req.header('User-Agent')
    const version = c.req.header('x-desktop-version')
    const { error, ...logEvent } = c.get('logEvent') || {}

    if (!logEvent.userId && c.req.header('user-id')) {
      logEvent.userId = c.req.header('user-id')
    }

    // WARN(security): A query's failure quotes the statement the window sent, safe storage values filled in, so its log keeps the status and code alone.
    const isQuery = path.startsWith('/rpc/query/')
    const body =
      status >= 400 && !isQuery
        ? redactSecrets(await c.res.clone().text())
        : undefined

    log(status >= 400, {
      duration: `${Date.now() - startTime}ms`,
      method: c.req.method,
      path,
      status,
      ...(version ? { version } : {}),
      ...(userAgent ? { userAgent } : {}),
      ...logEvent,
      ...(isQuery ? {} : { error }),
      ...(body === undefined ? {} : { body }),
    })
  }
