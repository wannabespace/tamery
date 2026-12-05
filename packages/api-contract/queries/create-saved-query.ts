import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SavedQuery } from './schemas'

export const CreateSavedQuery = makeRpc('CreateSavedQuery', {
  error: ConnectionResourceNotFound,
  payload: {
    connectionResourceId: Uuid,
    createdAt: Schema.optional(Schema.Date),
    id: Schema.optional(Uuid),
    name: Schema.String,
    query: Schema.String,
  },
  success: Schema.UndefinedOr(SavedQuery),
}).middleware(Auth)
