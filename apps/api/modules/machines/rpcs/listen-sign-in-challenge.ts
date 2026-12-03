import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Challenge } from './schemas'

export const ListenSignInChallenge = Rpc.make('ListenSignInChallenge', {
  payload: Challenge,
  stream: true,
  success: Schema.Struct({ ready: Schema.Boolean }),
})
