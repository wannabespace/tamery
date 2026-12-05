import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { ShareFields } from './schemas'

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

export const ListShares = makeRpc('ListShares', {
  success: Schema.Array(SharedTable),
}).middleware(Auth)
