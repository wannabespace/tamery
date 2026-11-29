import { ratelimit } from '@orpc/ratelimit'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { machineAttestationInput } from '@tamery/shared/machine'

import { redis } from '~/lib/redis'
import { authMiddleware, orpc } from '~/orpc'

import { MachineAttestations } from '../../../attestation'

const limiter = new RedisRateLimiter(redis, {
  maxRequests: 30,
  prefix: 'machine-attest:',
  window: 60 * 1000,
})

export const attest = orpc
  .use(authMiddleware)
  .use(ratelimit({ key: ({ context }) => context.user.id, limiter }))
  .input(machineAttestationInput)
  .effect(function* attestHandler({ context, input }) {
    const attestations = yield* MachineAttestations
    yield* attestations.set(input.nonce, input.origin, context.user.id)
  })
