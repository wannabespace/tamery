import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { CreateSavedQuery } from './create-saved-query'
import { RemoveSavedQuery } from './remove-saved-query'
import { SavedQueryEvents } from './saved-query-events'
import { SyncSavedQueries } from './sync-saved-queries'
import { UpdateSavedQuery } from './update-saved-query'

export const QueriesRpcs = RpcGroup.make(
  CreateSavedQuery,
  SavedQueryEvents,
  RemoveSavedQuery,
  SyncSavedQueries,
  UpdateSavedQuery
).middleware(RequestLog)
