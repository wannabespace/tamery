import {
  BadRequest,
  InternalError,
  Unauthorized,
} from '@tamery/shared/errors/http'
import { Context, Schema } from 'effect'
import { RpcMiddleware } from 'effect/rpc'

export class BrowserId extends Context.Service<BrowserId, string>()(
  'machine/BrowserId'
) {}

export class Paired extends RpcMiddleware.Service<
  Paired,
  { provides: BrowserId }
>()('machine/Paired', { error: Unauthorized }) {}

/** WARN(contract): Declares `BadRequest` for `redactedNdjson`, which answers a payload that fails to decode with it. */
export class Unexpected extends RpcMiddleware.Service<Unexpected>()(
  'machine/Unexpected',
  { error: Schema.Union([InternalError, BadRequest]) }
) {}
