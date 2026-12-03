import { Forbidden } from '@tamery/shared/errors/http'
import { ChallengeMismatch } from '@tamery/shared/errors/machines'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Challenge } from './get-sign-in-device'

export const ExchangeSignInChallenge = Rpc.make('ExchangeSignInChallenge', {
  error: Schema.Union([ChallengeMismatch, Forbidden]),
  payload: { ...Challenge, verifier: Schema.String },
  success: Schema.Struct({ newUser: Schema.Boolean, token: Schema.String }),
})
