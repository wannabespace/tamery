import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect } from 'effect'

import { MachineAttestations } from '../attestation'

export const attestMachineHandler = MachinesRpcs.toLayerHandler(
  'AttestMachine',
  Effect.gen(function* makeAttestMachine() {
    const attestations = yield* MachineAttestations
    return ({ nonce, origin }) =>
      Effect.gen(function* attest() {
        const { user } = yield* CurrentSession
        yield* attestations.set(nonce, origin, user.id)
      })
  })
)
