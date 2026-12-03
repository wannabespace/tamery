import { Conflict } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Url, Uuid7 } from '../../../rpc/schemas'

export const RegisterMachine = Rpc.make('RegisterMachine', {
  error: Conflict,
  payload: {
    id: Uuid7,
    name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
    urls: Schema.mutable(Schema.Array(Url)).check(Schema.isMaxLength(4)),
  },
}).middleware(Auth)
