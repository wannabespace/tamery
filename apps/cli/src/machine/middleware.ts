import { InternalError, Unauthorized } from '@tamery/shared/errors/http'
import { Context } from 'effect'
import { RpcMiddleware } from 'effect/rpc'

export class BrowserId extends Context.Service<BrowserId, string>()(
  'machine/BrowserId'
) {}

export class Paired extends RpcMiddleware.Service<
  Paired,
  { provides: BrowserId }
>()('machine/Paired', { error: Unauthorized }) {}

export class Unexpected extends RpcMiddleware.Service<Unexpected>()(
  'machine/Unexpected',
  { error: InternalError }
) {}
