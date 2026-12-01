import { Schema } from 'effect'

// WARN(contract): `message` carries the user-facing text: errors cross IPC as bare messages, and diagnosis matches on them.
export class SshTunnelError extends Schema.TaggedError<SshTunnelError>()(
  'SshTunnelError',
  { message: Schema.String }
) {}

export class SshClientFailed extends Schema.TaggedError<SshClientFailed>()(
  'SshClientFailed',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}

export class ChannelOpenFailed extends Schema.TaggedError<ChannelOpenFailed>()(
  'ChannelOpenFailed',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}

export class HostKeyPromptFailed extends Schema.TaggedError<HostKeyPromptFailed>()(
  'HostKeyPromptFailed',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}

export class KnownHostsWriteFailed extends Schema.TaggedError<KnownHostsWriteFailed>()(
  'KnownHostsWriteFailed',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}
