import { PROXY_ERROR_MESSAGE } from '@tamery/shared/constants'
import { withMessage } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { HttpClientError } from 'effect/http'
import { RpcClientError } from 'effect/rpc'

export class ProxyUnreachable extends Schema.TaggedError<ProxyUnreachable>()(
  'ProxyUnreachable',
  { ...withMessage(PROXY_ERROR_MESSAGE), cause: Schema.Defect() }
) {}

const GATEWAY_STATUSES = new Set([502, 503, 504])

const isAnswered = (reason: RpcClientError.RpcClientError['reason']) =>
  reason._tag === 'HttpError' &&
  (reason.kind === 'DecodeError' ||
    reason.kind === 'EmptyBodyError' ||
    (reason.kind === 'StatusCodeError' &&
      !(
        reason.cause instanceof HttpClientError.StatusCodeError &&
        GATEWAY_STATUSES.has(reason.cause.response.status)
      )))

/** WARN(contract): `unreached` includes a gateway answering for a dead server; any other status or body the server sent is `answered`, such as a 426. */
export const getRpcFailure = (error: unknown) => {
  if (!(error instanceof RpcClientError.RpcClientError)) {
    return null
  }
  if (error.reason._tag === 'RpcClientDefect') {
    return 'defect'
  }
  return isAnswered(error.reason) ? 'answered' : 'unreached'
}
