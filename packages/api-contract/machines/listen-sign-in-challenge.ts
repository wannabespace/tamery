import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Challenge } from './schemas'

export const ListenSignInChallenge = makeRpc('ListenSignInChallenge', {
  payload: Challenge,
  stream: true,
  success: Schema.Struct({ ready: Schema.Boolean }),
})
