import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Challenge } from './get-sign-in-device'

export const ListenSignInChallenge = Rpc.make('ListenSignInChallenge', {
  payload: Challenge,
  stream: true,
  success: Schema.Struct({ ready: Schema.Boolean }),
})
