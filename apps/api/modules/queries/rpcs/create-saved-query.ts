import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const Uuid = Schema.String.check(Schema.isUUID())

export const SavedQuery = Schema.Struct({
  connectionResourceId: Schema.String,
  createdAt: Schema.Date,
  id: Schema.String,
  name: Schema.String,
  query: Schema.String,
  updatedAt: Schema.Date,
  userId: Schema.String,
})

export const CreateSavedQuery = Rpc.make('CreateSavedQuery', {
  error: ConnectionResourceNotFound,
  payload: {
    connectionResourceId: Uuid,
    createdAt: Schema.optionalKey(Schema.Date),
    id: Schema.optionalKey(Uuid),
    name: Schema.String,
    query: Schema.String,
  },
  success: Schema.UndefinedOr(SavedQuery),
}).middleware(Auth)
