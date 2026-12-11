import { AiKeyRefused, AiProviderUnreachable } from '@tamery/shared/errors/ai'
import { NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions, RateLimit, UserRateLimit } from '../middleware'

export const GetOpenRouterLimit = makeRpc('GetOpenRouterLimit', {
  error: Schema.Union([AiKeyRefused, AiProviderUnreachable, NotFound]),
  payload: { id: Uuid7 },
  success: Schema.Struct({
    limit: Schema.NullOr(
      Schema.Struct({ remaining: Schema.Number, total: Schema.Number })
    ),
    spentThisMonth: Schema.Number,
  }),
})
  .middleware(UserRateLimit)
  .middleware(AiPermissions)
  .annotate(RateLimit, {
    key: 'ai-open-router-limit',
    limit: 60,
    window: '1 hour',
  })
