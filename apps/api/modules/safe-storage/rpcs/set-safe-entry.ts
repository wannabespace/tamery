import { SAFE_VALUE_LENGTH } from '@tamery/shared/safe-storage'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SafeEntryName } from './remove-safe-entry'

export const SetSafeEntry = Rpc.make('SetSafeEntry', {
  payload: {
    name: SafeEntryName,
    value: Schema.String.check(
      Schema.isMinLength(SAFE_VALUE_LENGTH.min),
      Schema.isMaxLength(SAFE_VALUE_LENGTH.max)
    ),
  },
}).middleware(Auth)
