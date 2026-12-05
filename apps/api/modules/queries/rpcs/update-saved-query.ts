import { SavedQueryNotFound } from '@tamery/shared/errors/queries'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SavedQuery } from './schemas'

export const UpdateSavedQuery = Rpc.make('UpdateSavedQuery', {
  defect: RpcDefect,
  error: SavedQueryNotFound,
  payload: { id: Uuid, name: Schema.optional(Schema.String) },
  success: SavedQuery,
}).middleware(Auth)
