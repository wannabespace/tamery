import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { MachineAttestations } from '../attestation'
import { MachinesRpcs } from '../rpcs'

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
