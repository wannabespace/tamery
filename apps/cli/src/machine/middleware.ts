import { InternalError, Unauthorized } from '@tamery/shared/errors/http'
import { Context } from 'effect'
import { RpcMiddleware } from 'effect/rpc'

/** WARN(security): Read only from here, as the middleware authenticated it: a pairing file re-read later may be gone, and its absence never means the owner. */
export class Browser extends Context.Service<
  Browser,
  { id: string; teammate: { id: string; label: string } | null }
>()('machine/Browser') {}

export class Paired extends RpcMiddleware.Service<
  Paired,
  { provides: Browser }
>()('machine/Paired', { error: Unauthorized }) {}

export class Unexpected extends RpcMiddleware.Service<Unexpected>()(
  'machine/Unexpected',
  { error: InternalError }
) {}
