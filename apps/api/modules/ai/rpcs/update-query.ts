import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { RpcDefect } from '@tamery/shared/rpc'
import { limited } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import {
  PaidAi,
  Permissions,
  RequiredPermission,
} from '../../../rpc/middleware'

export const UpdateQuery = Rpc.make('UpdateQuery', {
  defect: RpcDefect,
  error: AiRequestFailed,
  payload: {
    context: limited(AI_QUERY_LIMITS.context),
    editor: limited(AI_QUERY_LIMITS.query),
    images: Schema.Array(
      Schema.Struct({
        data: Schema.Uint8Array.check(
          Schema.isMaxLength(AI_QUERY_LIMITS.imageBytes)
        ),
        type: Schema.String.check(Schema.isStartingWith('image/')),
      })
    ).check(Schema.isMaxLength(AI_QUERY_LIMITS.images)),
    prompt: limited(AI_QUERY_LIMITS.prompt),
    query: limited(AI_QUERY_LIMITS.query),
    type: Schema.Enum(ConnectionType),
  },
  success: Schema.String,
})
  .middleware(PaidAi)
  .middleware(Permissions)
  .annotate(RequiredPermission, 'ai.query.use')
