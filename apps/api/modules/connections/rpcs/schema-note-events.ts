import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { SchemaNote } from './create-schema-note'

export const SchemaNoteEvents = Rpc.make('SchemaNoteEvents', {
  stream: true,
  success: Schema.Union([SyncChange(SchemaNote), KeepAlive]),
}).middleware(Auth)
