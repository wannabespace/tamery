import { PROXY_ERROR_MESSAGE } from '@tamery/shared/constants'
import { withMessage } from '@tamery/shared/errors/http'
import { Schema } from 'effect'

export class ProxyUnreachable extends Schema.TaggedError<ProxyUnreachable>()(
  'ProxyUnreachable',
  { ...withMessage(PROXY_ERROR_MESSAGE), cause: Schema.Defect() }
) {}
