import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Challenge } from './schemas'

export const ListenSignInChallenge = Rpc.make('ListenSignInChallenge', {
  defect: RpcDefect,
  payload: Challenge,
  stream: true,
  success: Schema.Struct({ ready: Schema.Boolean }),
})
