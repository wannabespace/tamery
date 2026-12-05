import {
  FreeShareLimitReached,
  ShareNotSynced,
  ShareReadOnly,
  ShareTargetGone,
} from '@tamery/shared/errors/shares'
import { ShareSavePayload } from '@tamery/shared/share'
import { Schema } from 'effect'

import { Permissions } from '../middleware'
import { makeRpc } from '../rpc'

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
