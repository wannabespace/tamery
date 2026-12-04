import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Challenge } from './schemas'

export const GetSignInDevice = Rpc.make('GetSignInDevice', {
  defect: RpcDefect,
  payload: Challenge,
  success: Schema.NullOr(
    Schema.Struct({
      label: Schema.NullOr(Schema.String),
      location: Schema.NullOr(Schema.String),
    })
  ),
}).middleware(Auth)
