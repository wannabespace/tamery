import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { UuidV7 } from './remove-connection-machine'

export const RemoveMachine = Rpc.make('RemoveMachine', {
  payload: { id: UuidV7 },
}).middleware(Auth)
