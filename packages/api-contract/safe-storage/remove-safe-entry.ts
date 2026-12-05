import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { SafeEntryName } from './schemas'

export const RemoveSafeEntry = makeRpc('RemoveSafeEntry', {
  payload: { name: SafeEntryName },
}).middleware(Auth)
