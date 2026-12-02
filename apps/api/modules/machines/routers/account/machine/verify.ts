import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { MachineAttestations } from '../../../attestation'
import type { MachineAttestationPayload } from '../../../rpcs'

export const verify = Effect.fn('account.machine.verify')(function* verify(
  input: typeof MachineAttestationPayload.Type
) {
  const { user } = yield* CurrentSession
  const attestations = yield* MachineAttestations
  return (yield* attestations.take(input.nonce, input.origin)) === user.id
})
