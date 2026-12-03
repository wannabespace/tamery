import type { AppMessagePart } from '@tamery/ai/message'
import { KeepAlive, Output } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { RowFields } from './chat-events'

export const ChatMessagePartRow = Schema.Struct({
  ...RowFields,
  messageId: Schema.String,
  order: Schema.Number,
  part: Output<AppMessagePart>(),
})

export const ChatMessagePartEvents = Rpc.make('ChatMessagePartEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ChatMessagePartRow), KeepAlive]),
}).middleware(Auth)
