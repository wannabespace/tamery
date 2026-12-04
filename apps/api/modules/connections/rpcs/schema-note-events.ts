import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { SchemaNote } from './schemas'

export const SchemaNoteEvents = Rpc.make('SchemaNoteEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(SchemaNote),
}).middleware(Auth)
