import { AI_PROVIDER_STATUSES } from '@tamery/shared/ai-provider'
import { Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

export const recordAgentFailure = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      id: Schema.String.check(Schema.isUUID(7)),
      startedAt: Schema.Finite,
      status: Schema.Literals(AI_PROVIDER_STATUSES),
    })
  )
  .effect(function* recordAgentFailureHandler({ context, input }) {
    const aiProviders = yield* AiProviders
    const rows = yield* aiProviders.list(context.user.id)
    if (!rows.some(({ id, kind }) => id === input.id && kind === 'agent')) {
      return
    }
    yield* aiProviders.recordStatus(
      context.user.id,
      input.id,
      input.status,
      new Date(Math.min(input.startedAt, Date.now()))
    )
  })
