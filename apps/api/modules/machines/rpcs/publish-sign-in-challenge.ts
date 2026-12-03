import { NotFound } from '@tamery/shared/errors/http'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Challenge } from './get-sign-in-device'

export const PublishSignInChallenge = Rpc.make('PublishSignInChallenge', {
  error: NotFound,
  payload: Challenge,
}).middleware(Auth)
