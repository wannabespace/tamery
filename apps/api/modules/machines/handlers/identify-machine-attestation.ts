import { MachinesRpcs } from '@tamery/api-contract/machines'
import { users } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { MachineAttestations } from '../attestation'

export const identifyMachineAttestationHandler = MachinesRpcs.toLayerHandler(
  'IdentifyMachineAttestation',
  Effect.gen(function* makeIdentifyMachineAttestation() {
    const attestations = yield* MachineAttestations
    const db = yield* Db
    return ({ nonce, origin }) =>
      Effect.gen(function* identify() {
        const userId = yield* attestations.take(nonce, origin)
        if (userId === null) {
          return null
        }
        const [user] = yield* db
          .select({ email: users.email, id: users.id, name: users.name })
          .from(users)
          .where(eq(users.id, userId))
        return user ?? null
      }).pipe(Db.orDie)
  })
)
