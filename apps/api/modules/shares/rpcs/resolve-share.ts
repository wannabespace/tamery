import { Dialect } from '@tamery/shared/enums/connection-type'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { ShareAccessError, ShareUnlockError } from '@tamery/shared/share'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'
import { z } from 'zod'

import { ProxySecret } from '../../../rpc/middleware'
import { ShareFields } from './schemas'

const ResolvedShare = Schema.Struct({
  ...ShareFields,
  connectionString: Schema.String,
  dialect: Schema.Enum(Dialect),
  token: Schema.NullOr(Schema.String),
})

export const ResolveShare = Rpc.make('ResolveShare', {
  defect: RpcDefect,
  error: Schema.Union([ShareAccessError, ShareUnlockError]),
  payload: {
    id: Uuid,
    token: Schema.NullOr(
      Schema.String.check(
        Schema.isPattern(z.regexes.hex),
        Schema.isMinLength(64),
        Schema.isMaxLength(64)
      )
    ),
    unlock: Schema.NullOr(
      Schema.Struct({ client: Schema.String, password: Schema.NonEmptyString })
    ),
  },
  success: ResolvedShare,
}).middleware(ProxySecret)
