import { Schema } from 'effect'

import { makeRpc } from '../rpc'
import { Challenge } from './schemas'

export const ListenSignInChallenge = makeRpc('ListenSignInChallenge', {
  payload: Challenge,
  stream: true,
  success: Schema.Struct({ ready: Schema.Boolean }),
})
