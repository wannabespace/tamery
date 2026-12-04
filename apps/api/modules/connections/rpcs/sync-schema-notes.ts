import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { SchemaNote } from './schemas'

export const SyncSchemaNotes = Rpc.make('SyncSchemaNotes', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(SchemaNote)),
}).middleware(Auth)
