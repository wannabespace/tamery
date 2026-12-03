import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { ShareFields } from './resolve-share'

const SharedTable = Schema.Struct({
  ...ShareFields,
  connection: Schema.NullOr(
    Schema.Struct({
      label: Schema.NullOr(Schema.String),
      name: Schema.String,
      provider: Schema.NullOr(Schema.Enum(Provider)),
      type: Schema.Enum(ConnectionType),
    })
  ),
  connectionResourceId: Schema.String,
  hasPassword: Schema.Boolean,
})

export const ListShares = Rpc.make('ListShares', {
  success: Schema.Array(SharedTable),
}).middleware(Auth)
