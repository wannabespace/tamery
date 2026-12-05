import { Forbidden } from '@tamery/shared/errors/http'
import { ChallengeMismatch } from '@tamery/shared/errors/machines'
import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Challenge } from './schemas'

export const ExchangeSignInChallenge = makeRpc('ExchangeSignInChallenge', {
  error: Schema.Union([ChallengeMismatch, Forbidden]),
  payload: { ...Challenge, verifier: Schema.String },
  success: Schema.Struct({ newUser: Schema.Boolean, token: Schema.String }),
})
