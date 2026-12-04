import { Forbidden } from '@tamery/shared/errors/http'
import { ChallengeMismatch } from '@tamery/shared/errors/machines'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Challenge } from './schemas'

export const ExchangeSignInChallenge = Rpc.make('ExchangeSignInChallenge', {
  defect: RpcDefect,
  error: Schema.Union([ChallengeMismatch, Forbidden]),
  payload: { ...Challenge, verifier: Schema.String },
  success: Schema.Struct({ newUser: Schema.Boolean, token: Schema.String }),
})
