import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const Challenge = { codeChallenge: Schema.String }

export const GetSignInDevice = Rpc.make('GetSignInDevice', {
  payload: Challenge,
  success: Schema.NullOr(
    Schema.Struct({
      label: Schema.NullOr(Schema.String),
      location: Schema.NullOr(Schema.String),
    })
  ),
}).middleware(Auth)
