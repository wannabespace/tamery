import type { Permissions } from '@tamery/shared/billing/permissions'
import { Context } from 'effect'
import type { Permix } from 'permix'
import type { UAParser } from 'ua-parser-js'

// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type -- @tamery/api fills it in through `declare module`, so a contract never imports server types
export interface ServerTypes {}

type Server<K extends string> = K extends keyof ServerTypes
  ? ServerTypes[K]
  : never

type Session = Server<'session'>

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
    readonly aiProviders: Server<'aiProviderRow'>[] | null
    readonly permix: Permix<Permissions>
    readonly subscription: Server<'subscription'>
  }
>()('rpc/AiAccess') {}

export class Payer extends Context.Service<Payer, Server<'aiPayer'>>()(
  'rpc/Payer'
) {}
