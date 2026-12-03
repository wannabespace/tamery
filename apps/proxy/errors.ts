import { PRIVATE_HOST_MESSAGE } from '@tamery/connection/diagnose-network'
import {
  Forbidden,
  NotFound,
  Unauthorized,
  withMessage,
} from '@tamery/shared/errors/http'
import {
  ShareLocked,
  ShareNotFound,
  TooManyPasswordAttempts,
  WrongSharePassword,
} from '@tamery/shared/errors/shares'
import { Schema } from 'effect'

export class PrivateHost extends Schema.TaggedError<PrivateHost>()(
  'PrivateHost',
  withMessage(PRIVATE_HOST_MESSAGE)
) {
  static readonly status = 403
}

export class CertificateFilesUnreadable extends Schema.TaggedError<CertificateFilesUnreadable>()(
  'CertificateFilesUnreadable',
  withMessage(
    'The cloud proxy cannot read certificate files. Run `tamery machine` or open this connection in the desktop app.'
  )
) {
  static readonly status = 403
}

export class MachineCredentialsUnsupported extends Schema.TaggedError<MachineCredentialsUnsupported>()(
  'MachineCredentialsUnsupported',
  withMessage(
    'The cloud proxy cannot sign in with AWS, OIDC or Kerberos credentials. Run `tamery machine` or open this connection in the desktop app.'
  )
) {
  static readonly status = 403
}

export class SqlFilterInShare extends Schema.TaggedError<SqlFilterInShare>()(
  'SqlFilterInShare',
  withMessage('A shared view cannot hold a SQL filter')
) {
  static readonly status = 400
}

export class TooManyDatabaseReads extends Schema.TaggedError<TooManyDatabaseReads>()(
  'TooManyDatabaseReads',
  withMessage('Too Many Requests')
) {
  static readonly status = 429
}

export class ShareUnreadable extends Schema.TaggedError<ShareUnreadable>()(
  'ShareUnreadable',
  { cause: Schema.Unknown }
) {}

export const ConnectionError = Schema.Union([Forbidden, NotFound, Unauthorized])

export const ShareError = Schema.Union([
  ShareLocked,
  ShareNotFound,
  TooManyPasswordAttempts,
  WrongSharePassword,
])
