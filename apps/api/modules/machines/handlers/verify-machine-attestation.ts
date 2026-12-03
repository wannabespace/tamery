import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { MachineAttestations } from '../attestation'
import { MachinesRpcs } from '../rpcs'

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
