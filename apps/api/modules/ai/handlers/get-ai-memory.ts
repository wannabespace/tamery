import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { aiMemories } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

export const getAiMemoryHandler = AiRpcs.toLayerHandler(
  'GetAiMemory',
  Effect.gen(function* makeGetAiMemory() {
    const db = yield* Db
    return () =>
      Effect.andThen(CurrentSession, ({ user }) =>
        db
          .select({ memory: aiMemories.memory })
          .from(aiMemories)
          .where(eq(aiMemories.userId, user.id))
          .pipe(Effect.map(([row]) => row?.memory ?? ''))
      ).pipe(Db.orDie)
  })
)
