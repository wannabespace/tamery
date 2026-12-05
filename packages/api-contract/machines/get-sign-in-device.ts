import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { Challenge } from './schemas'

export const GetSignInDevice = makeRpc('GetSignInDevice', {
  payload: Challenge,
  success: Schema.NullOr(
    Schema.Struct({
      label: Schema.NullOr(Schema.String),
      location: Schema.NullOr(Schema.String),
    })
  ),
}).middleware(Auth)
