import { compactPercent } from '@tamery/ai/models/settings'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'

export const UpdateChat = makeRpc('UpdateChat', {
  payload: {
    compactPercent: Schema.optional(Schema.NullOr(compactPercent)),
    id: Uuid,
    pinnedAt: Schema.optional(Schema.NullOr(Schema.Date)),
    title: Schema.optional(Schema.NullOr(Schema.String)),
  },
}).middleware(AiPermissions)
