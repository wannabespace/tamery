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

// WARN(contract): `Permissions`, not `AiPermissions`: these run Tamery's own query model, so Tamery always pays and a user's provider never does.
export const FixQuery = Rpc.make('FixQuery', {
  defect: RpcDefect,
  error: AiRequestFailed,
  payload: {
    context: limited(AI_QUERY_LIMITS.context),
    editor: limited(AI_QUERY_LIMITS.query),
    error: limited(AI_QUERY_LIMITS.error),
    query: limited(AI_QUERY_LIMITS.query),
    type: Schema.Enum(ConnectionType),
  },
  success: Schema.String,
})
  .middleware(PaidAi)
  .middleware(Permissions)
  .annotate(RequiredPermission, 'ai.query.use')
