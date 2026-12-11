import { RequestError } from '@agentclientprotocol/sdk'
import { AGENT_SIGNED_OUT_ERROR } from '@tamery/shared/ai/provider'
import { KEYCHAIN_LOCKED_ERROR } from '@tamery/shared/desktop/keychain'
import { toError } from '@tamery/shared/utils'
import { Cause, Schema } from 'effect'

const reported = { message: Schema.String }

/** WARN(engine): An IPC failure reaches the renderer as its bare message. */
export class QueryProcessStopped extends Schema.TaggedError<QueryProcessStopped>()(
  'QueryProcessStopped',
  {}
) {
  override readonly message = 'The database process stopped'
}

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

export class McpServerFailed extends Schema.TaggedError<McpServerFailed>()(
  'McpServerFailed',
  reported
) {}

export class FolderFailed extends Schema.TaggedError<FolderFailed>()(
  'FolderFailed',
  reported
) {}

/** WARN(sync): `isAgentSignedOut` matches it by message. */
export class AgentSignedOut extends Schema.TaggedError<AgentSignedOut>()(
  'AgentSignedOut',
  {}
) {
  override readonly message = AGENT_SIGNED_OUT_ERROR
}

/** WARN(contract): ACP's `authRequired` error, code -32000, is the only sign an agent is not signed in. */
export const isAuthRequired = (cause: unknown) =>
  cause instanceof RequestError && cause.code === -32_000

export class McpFailed extends Schema.TaggedError<McpFailed>()(
  'McpFailed',
  reported
) {}

export class McpIdle extends Schema.TaggedError<McpIdle>()('McpIdle', {}) {
  override readonly message = 'Open Tamery and sign in first.'
}

export class McpStarting extends Schema.TaggedError<McpStarting>()(
  'McpStarting',
  {}
) {
  override readonly message =
    'Tamery is still starting. Try again in a few seconds.'
}

/** WARN(sync): `isKeychainLocked` matches it by message. */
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

export const causeMessage = (cause: Cause.Cause<unknown>) =>
  Cause.hasInterruptsOnly(cause)
    ? 'The operation was aborted'
    : toError(Cause.squash(cause)).message
