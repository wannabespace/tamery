import { RequestInfo } from '@tamery/api-contract/context'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Context as EffectContext, Layer, Scope } from 'effect'
import type { Context as HonoContext } from 'hono'
import { UAParser } from 'ua-parser-js'

import { ApiConfig } from '~/platform/config'
import { isDesktopOutdated } from '~/rpc/context'
import { handlersLayer } from '~/rpc/handlers'
import { runtime, services } from '~/runtime'
import type { AppVariables } from '~/variables'

const handlers = await runtime.runPromise(
  Layer.buildWithScope(handlersLayer, Scope.makeUnsafe())
)

export const createContext = (c: HonoContext<{ Variables: AppVariables }>) => {
  const ua = c.req.raw.headers.get('User-Agent')
  const userAgent = ua ? new UAParser(ua) : null
  const isDesktop = c.req.header('x-desktop') === 'true'
  const isAppOutdated = isDesktopOutdated(
    c.req.raw.headers,
    EffectContext.get(services, ApiConfig).MIN_DESKTOP_VERSION
  )
  const addLogData = (data: Record<string, unknown>) => {
    c.set('logEvent', { ...c.get('logEvent'), ...data })
  }

  return {
    addLogData,
    'effect/context': EffectContext.add(
      EffectContext.merge(services, handlers),
      RequestInfo,
      {
        clientIp: c.req.header(CLIENT_IP_HEADER) ?? null,
        headers: c.req.raw.headers,
        isAppOutdated,
        isDesktop,
        log: addLogData,
        userAgent,
      }
    ),
    headers: c.req.raw.headers,
    isAppOutdated,
    isDesktop,
    request: c.req.raw,
    userAgent,
  }
}

// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type -- a named type keeps the emitted router type under the serializer limit
export interface Context extends ReturnType<typeof createContext> {}
