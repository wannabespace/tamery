import { NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { Challenge } from './schemas'

export const PublishSignInChallenge = makeRpc('PublishSignInChallenge', {
  error: NotFound,
  payload: Challenge,
}).middleware(Auth)
