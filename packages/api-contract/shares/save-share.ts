import {
  FreeShareLimitReached,
  ShareNotSynced,
  ShareReadOnly,
  ShareTargetGone,
} from '@tamery/shared/errors/shares'
import { makeRpc } from '@tamery/shared/rpc'
import { ShareSavePayload } from '@tamery/shared/share'
import { Schema } from 'effect'

import { Permissions } from '../middleware'

export const SaveShare = makeRpc('SaveShare', {
  error: Schema.Union([
    FreeShareLimitReached,
    ShareNotSynced,
    ShareReadOnly,
    ShareTargetGone,
  ]),
  payload: ShareSavePayload,
  success: Schema.UndefinedOr(Schema.Struct({ id: Schema.String })),
}).middleware(Permissions)
