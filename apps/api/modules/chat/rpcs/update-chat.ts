import { BadRequest } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { Uuid } from '../../../rpc/schemas'

/** WARN(contract): `compactAt` is bounds-checked by the handler: its maximum comes from the model list, which the app does not bundle. */
export const UpdateChat = Rpc.make('UpdateChat', {
  error: BadRequest,
  payload: {
    compactAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
    id: Uuid,
    pinnedAt: Schema.optionalKey(Schema.NullOr(Schema.Date)),
    title: Schema.optionalKey(Schema.NullOr(Schema.String)),
  },
}).middleware(AiPermissions)
