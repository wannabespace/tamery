import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RemoveSavedQuery = Rpc.make('RemoveSavedQuery', {
  payload: { id: Schema.String.check(Schema.isUUID(7)) },
}).middleware(Auth)
