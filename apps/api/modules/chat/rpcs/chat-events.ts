import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'

export const RowFields = {
  createdAt: Schema.Date,
  id: Schema.String,
  updatedAt: Schema.Date,
}

export const ChatRow = Schema.Struct({
  ...RowFields,
  compactAt: Schema.NullOr(Schema.Number),
  compaction: Schema.NullOr(
    Schema.Struct({ summary: Schema.String, throughMessageId: Schema.String })
  ),
  connectionResourceId: Schema.String,
  parentChatId: Schema.NullOr(Schema.String),
  pinnedAt: Schema.NullOr(Schema.Date),
  title: Schema.NullOr(Schema.String),
})

export const ChatEvents = Rpc.make('ChatEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ChatRow), KeepAlive]),
}).middleware(Auth)
