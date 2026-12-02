import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { MachineAttestations } from '../../../attestation'
import type { MachineAttestationPayload } from '../../../rpcs'

export const attest = Effect.fn('account.machine.attest')(function* attest(
  input: typeof MachineAttestationPayload.Type
) {
  const { user } = yield* CurrentSession
  yield* rateLimit({
    key: `machine-attest:${user.id}`,
    limit: 30,
    window: '1 minute',
  })
  const attestations = yield* MachineAttestations
  yield* attestations.set(input.nonce, input.origin, user.id)
})
