import { BadRequest, Unauthorized } from '@tamery/shared/errors/http'
import { RpcMiddleware } from 'effect/rpc'

import type { RequestInfo } from './context'

/** WARN(contract): Declares `BadRequest` for `redactedNdjson`, which answers a payload that fails to decode with it. */
export class RequestLog extends RpcMiddleware.Service<
  RequestLog,
  { provides: RequestInfo }
>()('proxy/RequestLog', { error: BadRequest }) {}

export class WebOrigin extends RpcMiddleware.Service<
  WebOrigin,
  { requires: RequestInfo }
>()('proxy/WebOrigin', { error: Unauthorized }) {}
