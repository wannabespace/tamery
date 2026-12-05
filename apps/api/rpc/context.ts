import type { Permissions } from '@tamery/shared/permissions'
import { Context } from 'effect'
import type { Permix } from 'permix'
import type { UAParser } from 'ua-parser-js'

import type { auth } from '../lib/auth'
import type { AiPayer, AiProviderRow, Subscription } from '../modules/billing'

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>

export class RequestInfo extends Context.Service<
  RequestInfo,
  {
    readonly clientIp: string | null
    readonly headers: Headers
    readonly isAppOutdated: boolean
    readonly isDesktop: boolean
    readonly log: (data: Record<string, unknown>) => void
    readonly userAgent: UAParser | null
  }
>()('rpc/RequestInfo') {}

export class CurrentSession extends Context.Service<CurrentSession, Session>()(
  'rpc/CurrentSession'
) {}

export class MaybeSession extends Context.Service<
  MaybeSession,
  {
    readonly session: Session['session'] | null
    readonly user: Session['user'] | null
  }
>()('rpc/MaybeSession') {}

export class AiAccess extends Context.Service<
  AiAccess,
  {
    readonly aiProviders: AiProviderRow[] | null
    readonly permix: Permix<Permissions>
    readonly subscription: Subscription
  }
>()('rpc/AiAccess') {}

export class Payer extends Context.Service<Payer, AiPayer>()('rpc/Payer') {}

// WARN(deprecated): MIN_DESKTOP_VERSION is a 0.x minor (1.x is held back by RPC_MIN_VERSION); remove after 2027-01.
export const isDesktopOutdated = (
  headers: Headers,
  minDesktopVersion: number | undefined
) => {
  const [major, minor] =
    (headers.get('x-app-version') || headers.get('x-desktop-version'))
      ?.split('.')
      .map(Number) ?? []
  return (
    headers.get('x-desktop') === 'true' &&
    major === 0 &&
    !!minDesktopVersion &&
    !!minor &&
    minor < minDesktopVersion
  )
}
