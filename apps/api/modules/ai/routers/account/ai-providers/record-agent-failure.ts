import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { CurrentSession } from '~/rpc/context'

import type { AiProvidersRecordAgentFailurePayload } from '../../../rpcs'

export const recordAgentFailure = Effect.fn(
  'account.aiProviders.recordAgentFailure'
)(function* recordAgentFailure(
  input: typeof AiProvidersRecordAgentFailurePayload.Type
) {
  const { user } = yield* CurrentSession
  const aiProviders = yield* AiProviders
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
