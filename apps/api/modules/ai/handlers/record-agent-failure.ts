import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { CurrentSession } from '~/rpc/context'

import { AiRpcs } from '../rpcs'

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
      })
  })
)
