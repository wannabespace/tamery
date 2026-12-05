import * as wire from '@tamery/shared/errors/machine'
import { redactSecrets } from '@tamery/shared/telemetry/sanitize-log'
import { Effect } from 'effect'

import type {
  KeychainRefused,
  MachineKeyLost,
  VaultUnreadable,
} from '../errors'

const toWire = (
  failure: KeychainRefused | MachineKeyLost | VaultUnreadable
) => {
  switch (failure._tag) {
    case 'KeychainRefused': {
      return new wire.KeychainRefused()
    }
    case 'MachineKeyLost': {
      return new wire.MachineKeyLost()
    }
    default: {
      return new wire.VaultUnreadable({
        message: redactSecrets(failure.message),
      })
    }
  }
}

export const fromVault = <A, R>(
  effect: Effect.Effect<
    A,
    KeychainRefused | MachineKeyLost | VaultUnreadable,
    R
  >
) => Effect.mapError(effect, toWire)
