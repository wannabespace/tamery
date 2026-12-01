import { KEYCHAIN_LOCKED_ERROR } from '@tamery/shared/keychain'
import { toError } from '@tamery/shared/utils'
import { Cause, Schema } from 'effect'

const reported = { message: Schema.String }

/** WARN: Carries the text the renderer shows: an IPC failure arrives there as its bare message. */
export class QueryProcessStopped extends Schema.TaggedError<QueryProcessStopped>()(
  'QueryProcessStopped',
  {}
) {
  override readonly message = 'The database process stopped'
}

/** WARN: The query process answered a request with this text: a copy that failed, or a call that threw. */
export class QueryProcessFailed extends Schema.TaggedError<QueryProcessFailed>()(
  'QueryProcessFailed',
  reported
) {}

export class CopyFailed extends Schema.TaggedError<CopyFailed>()(
  'CopyFailed',
  reported
) {}

export class MachineRefused extends Schema.TaggedError<MachineRefused>()(
  'MachineRefused',
  reported
) {}

export class AcpFailed extends Schema.TaggedError<AcpFailed>()(
  'AcpFailed',
  reported
) {}

export class McpFailed extends Schema.TaggedError<McpFailed>()(
  'McpFailed',
  reported
) {}

/** WARN: Carries `KEYCHAIN_LOCKED_ERROR` as its message: `isKeychainLocked` matches it by message. */
export class KeychainLocked extends Schema.TaggedError<KeychainLocked>()(
  'KeychainLocked',
  {}
) {
  override readonly message = KEYCHAIN_LOCKED_ERROR
}

export class StoreWriteFailed extends Schema.TaggedError<StoreWriteFailed>()(
  'StoreWriteFailed',
  reported
) {}

export const copyFailed = (cause: unknown) =>
  new CopyFailed({ message: toError(cause).message })

export const storeWriteFailed = (cause: unknown) =>
  new StoreWriteFailed({ message: toError(cause).message })

/** WARN: The text a cancelled copy or tool call reported when it ran on an `AbortSignal`, which the renderer and the MCP log show. */
export const causeMessage = (cause: Cause.Cause<unknown>) =>
  Cause.hasInterruptsOnly(cause)
    ? 'The operation was aborted'
    : toError(Cause.squash(cause)).message
