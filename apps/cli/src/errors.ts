import type { DriverError } from '@tamery/connection/errors/errors'
import { replaceErrorPrefix } from '@tamery/connection/queries'
import { toError, uppercaseFirst } from '@tamery/shared/utils'
import { Redacted, Schema } from 'effect'

import { paint } from './paint'

const reported = { message: Schema.String }

const caused = {
  cause: Schema.optionalKey(Schema.Redacted(Schema.Unknown)),
  message: Schema.String,
}

export class UsageError extends Schema.TaggedError<UsageError>()(
  'UsageError',
  reported
) {}

export class NeedsTerminal extends Schema.TaggedError<NeedsTerminal>()(
  'NeedsTerminal',
  reported
) {}

export class NotAllowed extends Schema.TaggedError<NotAllowed>()(
  'NotAllowed',
  reported
) {}

export class ConnectionNotFound extends Schema.TaggedError<ConnectionNotFound>()(
  'ConnectionNotFound',
  reported
) {}

export class UpdateFailed extends Schema.TaggedError<UpdateFailed>()(
  'UpdateFailed',
  reported
) {}

export class InstallFailed extends Schema.TaggedError<InstallFailed>()(
  'InstallFailed',
  caused
) {}

export class LatestVersionUnknown extends Schema.TaggedError<LatestVersionUnknown>()(
  'LatestVersionUnknown',
  caused
) {}

export class SessionCheckFailed extends Schema.TaggedError<SessionCheckFailed>()(
  'SessionCheckFailed',
  caused
) {}

export class VaultUnreadable extends Schema.TaggedError<VaultUnreadable>()(
  'VaultUnreadable',
  caused
) {}

export class DuckdbInstallFailed extends Schema.TaggedError<DuckdbInstallFailed>()(
  'DuckdbInstallFailed',
  caused
) {}

export class ListenFailed extends Schema.TaggedError<ListenFailed>()(
  'ListenFailed',
  caused
) {}

export class QueryFailed extends Schema.TaggedError<QueryFailed>()(
  'QueryFailed',
  caused
) {}

export class NotSignedIn extends Schema.TaggedError<NotSignedIn>()(
  'NotSignedIn',
  {}
) {
  override readonly message = `Not signed in. Run ${paint.accent('tamery login')}.`
}

export class SignedOut extends Schema.TaggedError<SignedOut>()('SignedOut', {
  email: Schema.String,
}) {
  override readonly message = `${this.email} signed out of this computer, so the machine stopped. Run ${paint.accent('tamery login')}, then ${paint.accent('tamery machine')} again.`
}

export class SignInRejected extends Schema.TaggedError<SignInRejected>()(
  'SignInRejected',
  {}
) {
  override readonly message =
    'Tamery did not accept the new session. Try again.'
}

export class KeychainRefused extends Schema.TaggedError<KeychainRefused>()(
  'KeychainRefused',
  {}
) {
  override readonly message =
    'The keychain refused the machine key. Unlock it and run the command again.'
}

export class MachineKeyLost extends Schema.TaggedError<MachineKeyLost>()(
  'MachineKeyLost',
  {}
) {
  override readonly message =
    'The machine key is gone from the keychain, so the saved secrets cannot be read. Run `tamery logout` to start over.'
}

export class PortBusy extends Schema.TaggedError<PortBusy>()('PortBusy', {
  port: Schema.Number,
}) {
  override readonly message = `Port ${this.port} is busy. Is another machine running? Use --port to pick another.`
}

export const causedBy =
  <E>(
    failure: new (props: {
      cause: Redacted.Redacted<unknown>
      message: string
    }) => E
  ) =>
  (cause: unknown) =>
    new failure({
      cause: Redacted.make(cause),
      message: toError(cause).message,
    })

// WARN(sync): Mirrors `handleQueryError` in `@tamery/connection/queries`.
export const queryFailed = (failure: DriverError) => {
  const cause = Redacted.value(failure.cause)
  const first =
    cause instanceof AggregateError && cause.errors.length > 0
      ? cause.errors[0]
      : cause
  return new QueryFailed({
    cause: Redacted.make(failure),
    message:
      first instanceof Error
        ? uppercaseFirst(replaceErrorPrefix(first.message))
        : String(first),
  })
}
