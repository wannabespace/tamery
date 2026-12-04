import {
  FreeShareLimitReached,
  ShareNotSynced,
  ShareReadOnly,
  ShareTargetGone,
} from '@tamery/shared/errors/shares'
import { RpcDefect } from '@tamery/shared/rpc'
import { ShareSavePayload } from '@tamery/shared/share'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions } from '../../../rpc/middleware'

export const SaveShare = Rpc.make('SaveShare', {
  defect: RpcDefect,
  error: Schema.Union([
    FreeShareLimitReached,
    ShareNotSynced,
    ShareReadOnly,
    ShareTargetGone,
  ]),
  payload: ShareSavePayload,
  success: Schema.UndefinedOr(Schema.Struct({ id: Schema.String })),
}).middleware(Permissions)
