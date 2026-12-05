import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { SchemaNote } from './schemas'

export const SchemaNoteEvents = makeRpc('SchemaNoteEvents', {
  stream: true,
  success: SyncChange(SchemaNote),
}).middleware(Auth)
