import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect } from 'effect'

import { MachineAttestations } from '../attestation'

export const verifyMachineAttestationHandler = MachinesRpcs.toLayerHandler(
  'VerifyMachineAttestation',
  Effect.gen(function* makeVerifyMachineAttestation() {
    const attestations = yield* MachineAttestations
    return ({ nonce, origin }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        attestations
          .take(nonce, origin)
          .pipe(Effect.map((userId) => userId === user.id))
      )
  })
)
