import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SafeEntryName } from './schemas'

export const RemoveSafeEntry = makeRpc('RemoveSafeEntry', {
  payload: { name: SafeEntryName },
}).middleware(Auth)
