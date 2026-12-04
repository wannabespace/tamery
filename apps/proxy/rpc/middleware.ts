import { Unauthorized } from '@tamery/shared/errors/http'
import { RpcMiddleware } from 'effect/rpc'

import type { RequestInfo } from './context'

export class RequestLog extends RpcMiddleware.Service<
  RequestLog,
  { provides: RequestInfo }
>()('proxy/RequestLog') {}

export class WebOrigin extends RpcMiddleware.Service<
  WebOrigin,
  { requires: RequestInfo }
>()('proxy/WebOrigin', { error: Unauthorized }) {}
