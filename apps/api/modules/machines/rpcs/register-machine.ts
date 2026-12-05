import { Conflict } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Url, Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RegisterMachine = Rpc.make('RegisterMachine', {
  defect: RpcDefect,
  error: Conflict,
  payload: {
    id: Uuid7,
    name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
    urls: Schema.Array(Url).check(Schema.isMaxLength(4)),
  },
}).middleware(Auth)
