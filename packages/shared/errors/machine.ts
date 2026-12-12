import { Data, Schema } from 'effect'

import { ALL_SECRET_FIELDS } from '../machine'
import { withMessage } from './http'

export class PairingDeclined extends Schema.TaggedError<PairingDeclined>()(
  'PairingDeclined',
  withMessage(
    'The machine did not allow this browser: it was declined, or nobody answered within 2 minutes. Click Connect again and allow it on that computer.'
  ),
  { httpApiStatus: 500 }
) {}

export class NotAttested extends Schema.TaggedError<NotAttested>()(
  'NotAttested',
  withMessage(
    'The machine could not confirm its account with Tamery. Check that it is online and signed in, then pair again.'
  ),
  { httpApiStatus: 500 }
) {}

export class OtherAccount extends Schema.TaggedError<OtherAccount>()(
  'OtherAccount',
  withMessage(
    'This machine is signed in to another Tamery account. Sign in to that one here, or run `tamery logout` and `tamery machine` on that computer.'
  ),
  { httpApiStatus: 500 }
) {}

export class NeedsSecrets extends Schema.TaggedError<NeedsSecrets>()(
  'NeedsSecrets',
  {
    ...withMessage(
      'Enter the missing connection details to run it on the machine.'
    ),
    connectionId: Schema.String,
    fields: Schema.Union([
      Schema.mutable(Schema.Array(Schema.String)),
      Schema.Literal(ALL_SECRET_FIELDS),
    ]),
  },
  { httpApiStatus: 500 }
) {}

export class Unconfirmed extends Schema.TaggedError<Unconfirmed>()(
  'Unconfirmed',
  {
    ...withMessage(
      'This connection opens a file or signs in with credentials from this computer, and nobody allowed these settings on the machine yet. Allow them to run it there.'
    ),
    connectionId: Schema.String,
  },
  { httpApiStatus: 500 }
) {}

export const MachineHostKey = Schema.Struct({
  fingerprint: Schema.String,
  host: Schema.String,
  keyType: Schema.String,
})

// WARN(sync): Starts with `SSH_TUNNEL_ERROR` from `@tamery/connection/ssh/params`, which this package cannot import.
export class UnknownHostKey extends Schema.TaggedError<UnknownHostKey>()(
  'UnknownHostKey',
  {
    ...withMessage(
      "SSH tunnel: The machine's computer doesn't know this SSH host's key. Trust it when Tamery asks, or connect to it once with ssh on that computer."
    ),
    hostKey: MachineHostKey,
  },
  { httpApiStatus: 500 }
) {}

export class KeychainRefused extends Schema.TaggedError<KeychainRefused>()(
  'KeychainRefused',
  withMessage(
    'The keychain refused the machine key. Unlock it and run the command again.'
  ),
  { httpApiStatus: 500 }
) {}

export class MachineKeyLost extends Schema.TaggedError<MachineKeyLost>()(
  'MachineKeyLost',
  withMessage(
    'The machine key is gone from the keychain, so the saved secrets cannot be read. Run `tamery logout` to start over.'
  ),
  { httpApiStatus: 500 }
) {}

export class VaultUnreadable extends Schema.TaggedError<VaultUnreadable>()(
  'VaultUnreadable',
  { message: Schema.String },
  { httpApiStatus: 500 }
) {}

export class PairingFailed extends Data.TaggedError('PairingFailed')<{
  message: string
}> {}

export class MachineOffline extends Schema.TaggedError<MachineOffline>()(
  'MachineOffline',
  withMessage(
    'The machine is offline. Open Tamery or run `tamery machine` on that computer.'
  ),
  { httpApiStatus: 409 }
) {}

export const MachineRefusal = Schema.Literals([
  'broken',
  'session',
  'unreadable',
  'version',
])

const REFUSALS = {
  broken: 'The machine’s answer was cut off. Try again.',
  expired:
    'The machine refused a request dated over an hour before its own clock. Check the clock on this device and on the machine.',
  repeated: 'The machine already got this request, so it did not run it again.',
  session: 'The machine restarted. Try again.',
  unreadable:
    'The machine could not read this request. If it signed out and in again since this browser connected, connect it again.',
  unverified:
    'Tamery could not verify that the answer came from the machine, so it dropped it. Try again.',
  version:
    'The machine runs another version of Tamery. Update Tamery there and here to the latest version.',
}

export class MachineRefused extends Schema.TaggedError<MachineRefused>()(
  'MachineRefused',
  {
    message: Schema.String,
    reason: Schema.Union([
      MachineRefusal,
      Schema.Literals(['expired', 'repeated', 'unverified']),
    ]),
  },
  { httpApiStatus: 409 }
) {
  static of(reason: MachineRefused['reason']) {
    return new MachineRefused({ message: REFUSALS[reason], reason })
  }
}

export class AgentsOff extends Schema.TaggedError<AgentsOff>()(
  'AgentsOff',
  withMessage(
    'That computer does not let your other devices use its agents. In Tamery there, turn on Settings → AI → Your other devices.'
  ),
  { httpApiStatus: 409 }
) {}

export class AgentsNotAllowed extends Schema.TaggedError<AgentsNotAllowed>()(
  'AgentsNotAllowed',
  withMessage(
    'That computer has not let this app chat with its agents. Allow it in Settings → Machines, then confirm on that computer.'
  ),
  { httpApiStatus: 403 }
) {}
