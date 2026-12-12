import { Conflict } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Url, Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const RegisterMachine = makeRpc('RegisterMachine', {
  error: Conflict,
  payload: {
    id: Uuid7,
    name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
    // WARN(deprecated): Room for a 0.99 machine's `--public-url`, which `Machines.register` drops; lower to 1 after 2027-01.
    urls: Schema.Array(Url).check(Schema.isMaxLength(4)),
  },
}).middleware(Auth)
