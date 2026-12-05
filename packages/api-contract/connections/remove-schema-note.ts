import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RemoveSchemaNote = makeRpc('RemoveSchemaNote', {
  payload: { id: Uuid7 },
}).middleware(Auth)
