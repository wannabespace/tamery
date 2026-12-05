import { NotFound } from '@tamery/shared/errors/http'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { Challenge } from './schemas'

export const PublishSignInChallenge = makeRpc('PublishSignInChallenge', {
  error: NotFound,
  payload: Challenge,
}).middleware(Auth)
