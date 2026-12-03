import { Conflict } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Url } from './attest-machine'
import { UuidV7 } from './remove-connection-machine'

export const RegisterMachine = Rpc.make('RegisterMachine', {
  error: Conflict,
  payload: {
    id: UuidV7,
    name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
    urls: Schema.mutable(Schema.Array(Url)).check(Schema.isMaxLength(4)),
  },
}).middleware(Auth)
