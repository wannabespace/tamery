import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid } from '../../../rpc/schemas'
import { SavedQuery } from './schemas'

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
