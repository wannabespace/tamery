import { SAFE_VALUE_LENGTH } from '@tamery/shared/ai/safe-storage'
import { Conflict } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { SafeEntryName } from './schemas'

export const SetSafeEntry = makeRpc('SetSafeEntry', {
  error: Conflict,
  payload: {
    name: SafeEntryName,
    // WARN(contract): Absent means replace: released clients send no flag and expect an upsert.
    replace: Schema.optional(Schema.Boolean),
    value: Schema.String.check(
      Schema.isMinLength(SAFE_VALUE_LENGTH.min),
      Schema.isMaxLength(SAFE_VALUE_LENGTH.max)
    ),
  },
}).middleware(Auth)
