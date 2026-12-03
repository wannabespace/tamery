import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { UuidV7 } from './create-connection'

export const RemoveSchemaNote = Rpc.make('RemoveSchemaNote', {
  payload: { id: UuidV7 },
}).middleware(Auth)
