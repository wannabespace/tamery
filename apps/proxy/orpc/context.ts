import type { QueryServices } from '@tamery/connection/queries/executors'
import type { Context as EffectContext } from 'effect'
import type { Context as HonoContext } from 'hono'
import { UAParser } from 'ua-parser-js'

import type { ApiClient } from '../api-client'
import type { ShareRows } from '../share-rows'
import type { AppVariables } from '../variables'
import { mapTaggedErrors } from './errors'

export const createContext = (
  c: HonoContext<{ Variables: AppVariables }>,
  services: EffectContext.Context<ApiClient | QueryServices | ShareRows>
) => {
  const ua = c.req.raw.headers.get('User-Agent')
  const userAgent = ua ? new UAParser(ua) : null

  return {
    addLogData: (data: Record<string, unknown>) => {
      c.set('logEvent', { ...c.get('logEvent'), ...data })
    },
    'effect/context': services,
    'effect/wrap': mapTaggedErrors,
    headers: c.req.raw.headers,
    request: c.req.raw,
    setHeader: (key: string, value: string) => {
      c.res.headers.set(key, value)
    },
    userAgent,
  }
}

export type Context = ReturnType<typeof createContext>
