import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { SchemaNote } from './schemas'

export const SchemaNoteEvents = Rpc.make('SchemaNoteEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(SchemaNote),
}).middleware(Auth)
