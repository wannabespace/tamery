import { Conflict } from '@tamery/shared/errors/http'
import { Url, Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RegisterMachine = makeRpc('RegisterMachine', {
  error: Conflict,
  payload: {
    id: Uuid7,
    name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
    urls: Schema.Array(Url).check(Schema.isMaxLength(4)),
  },
}).middleware(Auth)
