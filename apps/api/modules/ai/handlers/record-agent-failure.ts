import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { Db } from '~/platform/db'

export const recordAgentFailureHandler = AiRpcs.toLayerHandler(
  'RecordAgentFailure',
  Effect.gen(function* makeRecordAgentFailure() {
    const aiProviders = yield* AiProviders
    return (input) =>
      Effect.gen(function* recordAgentFailure() {
        const { user } = yield* CurrentSession
        const rows = yield* aiProviders.list(user.id)
        if (!rows.some(({ id, kind }) => id === input.id && kind === 'agent')) {
          return
        }
        yield* aiProviders.recordStatus(
          user.id,
          input.id,
          input.status,
          new Date(Math.min(input.startedAt, Date.now()))
        )
      }).pipe(Db.orDie)
  })
)
