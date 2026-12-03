import { SAFE_ENTRY_NAME } from '@tamery/shared/safe-storage'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const SafeEntryName = Schema.String.check(
  Schema.isPattern(SAFE_ENTRY_NAME)
)

export const RemoveSafeEntry = Rpc.make('RemoveSafeEntry', {
  payload: { name: SafeEntryName },
}).middleware(Auth)
