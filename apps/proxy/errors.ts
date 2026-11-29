import { PRIVATE_HOST_MESSAGE } from '@tamery/connection/diagnose-network'
import { SESSION_NOT_FOUND_MESSAGE } from '@tamery/shared/constants'
import { shareAccessErrors, shareUnlockErrors } from '@tamery/shared/share'
import { Effect, Match, Schema } from 'effect'

const withMessage = (message: string) => ({
  message: Schema.String.pipe(
    Schema.withConstructorDefault(Effect.succeed(message))
  ),
})

export class SessionNotFound extends Schema.TaggedError<SessionNotFound>()(
  'SessionNotFound',
  {}
) {}

export class PrivateHost extends Schema.TaggedError<PrivateHost>()(
  'PrivateHost',
  withMessage(PRIVATE_HOST_MESSAGE)
) {}

export class CertificateFilesUnreadable extends Schema.TaggedError<CertificateFilesUnreadable>()(
  'CertificateFilesUnreadable',
  withMessage(
    'The cloud proxy cannot read certificate files. Run `tamery machine` or open this connection in the desktop app.'
  )
) {}

export class MachineCredentialsUnsupported extends Schema.TaggedError<MachineCredentialsUnsupported>()(
  'MachineCredentialsUnsupported',
  withMessage(
    'The cloud proxy cannot sign in with AWS, OIDC or Kerberos credentials. Run `tamery machine` or open this connection in the desktop app.'
  )
) {}

export class SqlFilterInShare extends Schema.TaggedError<SqlFilterInShare>()(
  'SqlFilterInShare',
  withMessage('A shared view cannot hold a SQL filter')
) {}

export class TooManyDatabaseReads extends Schema.TaggedError<TooManyDatabaseReads>()(
  'TooManyDatabaseReads',
  {}
) {}

export class ShareUnreadable extends Schema.TaggedError<ShareUnreadable>()(
  'ShareUnreadable',
  { cause: Schema.Unknown }
) {}

export class ShareLocked extends Schema.TaggedError<ShareLocked>()(
  'ShareLocked',
  {}
) {}

export class ShareNotFound extends Schema.TaggedError<ShareNotFound>()(
  'ShareNotFound',
  {}
) {}

export class TooManyPasswordAttempts extends Schema.TaggedError<TooManyPasswordAttempts>()(
  'TooManyPasswordAttempts',
  {}
) {}

export class WrongSharePassword extends Schema.TaggedError<WrongSharePassword>()(
  'WrongSharePassword',
  {}
) {}

export const ProxyErrorSchema = Schema.Union([
  CertificateFilesUnreadable,
  MachineCredentialsUnsupported,
  PrivateHost,
  SessionNotFound,
  ShareLocked,
  ShareNotFound,
  SqlFilterInShare,
  TooManyDatabaseReads,
  TooManyPasswordAttempts,
  WrongSharePassword,
])

export type ProxyError = typeof ProxyErrorSchema.Type

const forbidden = ({ message }: { message: string }) => ({
  code: 'FORBIDDEN',
  message,
})

export const getORPCErrorShape = Match.type<ProxyError>().pipe(
  Match.tagsExhaustive({
    CertificateFilesUnreadable: forbidden,
    MachineCredentialsUnsupported: forbidden,
    PrivateHost: forbidden,
    SessionNotFound: () => ({
      code: 'UNAUTHORIZED',
      message: SESSION_NOT_FOUND_MESSAGE,
    }),
    ShareLocked: () => ({
      code: 'LOCKED',
      message: shareAccessErrors.LOCKED.message,
    }),
    ShareNotFound: () => ({
      code: 'NOT_FOUND',
      message: shareAccessErrors.NOT_FOUND.message,
    }),
    SqlFilterInShare: ({ message }) => ({ code: 'BAD_REQUEST', message }),
    TooManyDatabaseReads: () => ({
      code: 'TOO_MANY_REQUESTS',
      message: undefined,
    }),
    TooManyPasswordAttempts: () => ({
      code: 'TOO_MANY_ATTEMPTS',
      message: shareUnlockErrors.TOO_MANY_ATTEMPTS.message,
    }),
    WrongSharePassword: () => ({
      code: 'WRONG_PASSWORD',
      message: shareUnlockErrors.WRONG_PASSWORD.message,
    }),
  })
)
