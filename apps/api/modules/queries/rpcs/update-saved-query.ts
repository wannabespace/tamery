import { SavedQueryNotFound } from '@tamery/shared/errors/queries'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SavedQuery, Uuid } from './create-saved-query'

export const UpdateSavedQuery = Rpc.make('UpdateSavedQuery', {
  error: SavedQueryNotFound,
  payload: { id: Uuid, name: Schema.optionalKey(Schema.String) },
  success: SavedQuery,
}).middleware(Auth)
