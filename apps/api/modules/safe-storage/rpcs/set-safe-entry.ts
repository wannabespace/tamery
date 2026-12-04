import { Conflict } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { SAFE_VALUE_LENGTH } from '@tamery/shared/safe-storage'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SafeEntryName } from './schemas'

export const SetSafeEntry = Rpc.make('SetSafeEntry', {
  error: Conflict,
  defect: RpcDefect,
  payload: {
    name: SafeEntryName,
    // WARN(contract): Absent means replace: released clients send no flag and expect an upsert.
    replace: Schema.optionalKey(Schema.Boolean),
    value: Schema.String.check(
      Schema.isMinLength(SAFE_VALUE_LENGTH.min),
      Schema.isMaxLength(SAFE_VALUE_LENGTH.max)
    ),
  },
}).middleware(Auth)
