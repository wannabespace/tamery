import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { aiMemories } from '@tamery/db/schema'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

export const setAiMemoryHandler = AiRpcs.toLayerHandler(
  'SetAiMemory',
  Effect.gen(function* makeSetAiMemory() {
    const db = yield* Db
    return ({ memory }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(
          db
            .insert(aiMemories)
            .values({ memory, userId: user.id })
            .onConflictDoUpdate({
              set: { memory, updatedAt: new Date() },
              target: aiMemories.userId,
            })
        )
      ).pipe(Db.orDie)
  })
)
