import { SavedQueryNotFound } from '@tamery/shared/errors/queries'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { SavedQuery } from './schemas'

export const UpdateSavedQuery = makeRpc('UpdateSavedQuery', {
  error: SavedQueryNotFound,
  payload: { id: Uuid, name: Schema.optional(Schema.String) },
  success: SavedQuery,
}).middleware(Auth)
