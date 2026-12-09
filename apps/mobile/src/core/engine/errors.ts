import { PROXY_ERROR_MESSAGE } from '@tamery/shared/constants'
import { withMessage } from '@tamery/shared/errors/http'
import { Schema } from 'effect'

export class PrivateCertificateUnsupported extends Schema.TaggedError<PrivateCertificateUnsupported>()(
  'PrivateCertificateUnsupported',
  {
    ...withMessage(
      "This connection asks for a certificate (a private CA or a client certificate), which Tamery can't use on an iPhone yet. Use a server certificate from a public authority, or open this connection on your computer."
    ),
    params: Schema.Array(Schema.String),
  }
) {}

export class NotOnPhone extends Schema.TaggedError<NotOnPhone>()('NotOnPhone', {
  message: Schema.String,
  reason: Schema.Literals(['file', 'private-host', 'not-synced', 'ssh']),
}) {}

export class ProxyUnreachable extends Schema.TaggedError<ProxyUnreachable>()(
  'ProxyUnreachable',
  { ...withMessage(PROXY_ERROR_MESSAGE), cause: Schema.Defect() }
) {}

export class ProxyRefused extends Schema.TaggedError<ProxyRefused>()(
  'ProxyRefused',
  { message: Schema.String, reason: Schema.String }
) {}

export const REFUSALS = {
  file: 'A database file only opens on your computer.',
  notSynced:
    'Only the name of this connection syncs, so the cloud cannot open it. Open it on your computer.',
  privateHost:
    'Tamery Cloud cannot reach a host on a private network. Open this connection on your computer.',
}
