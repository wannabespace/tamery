import { BadRequest } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'

/** WARN(contract): `compactAt` is bounds-checked by the handler: its maximum comes from the model list, which the app does not bundle. */
export const UpdateChat = Rpc.make('UpdateChat', {
  defect: RpcDefect,
  error: BadRequest,
  payload: {
    compactAt: Schema.optional(Schema.NullOr(Schema.Int)),
    id: Uuid,
    pinnedAt: Schema.optional(Schema.NullOr(Schema.Date)),
    title: Schema.optional(Schema.NullOr(Schema.String)),
  },
}).middleware(AiPermissions)
