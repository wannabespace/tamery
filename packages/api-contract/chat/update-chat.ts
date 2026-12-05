import { BadRequest } from '@tamery/shared/errors/http'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'
import { makeRpc } from '../rpc'

/** WARN(contract): `compactAt` is bounds-checked by the handler: its maximum comes from the model list, which the app does not bundle. */
export const UpdateChat = makeRpc('UpdateChat', {
  error: BadRequest,
  payload: {
    compactAt: Schema.optional(Schema.NullOr(Schema.Int)),
    id: Uuid,
    pinnedAt: Schema.optional(Schema.NullOr(Schema.Date)),
    title: Schema.optional(Schema.NullOr(Schema.String)),
  },
}).middleware(AiPermissions)
