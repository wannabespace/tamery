import { NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Challenge } from './schemas'

export const PublishSignInChallenge = Rpc.make('PublishSignInChallenge', {
  defect: RpcDefect,
  error: NotFound,
  payload: Challenge,
}).middleware(Auth)
