import type { AppMessageMetadata } from '@tamery/ai/message'
import { KeepAlive, Output } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { RowFields } from './chat-events'

// WARN(contract): Metadata, parts and chunks are typed, never checked: the AI SDK leaves `undefined` keys, which the JSON codec refuses.
export const ChatMessageRow = Schema.Struct({
  ...RowFields,
  chatId: Schema.String,
  metadata: Schema.NullOr(Output<AppMessageMetadata>()),
  role: Schema.Literals(['assistant', 'system', 'user']),
})

export const ChatMessageEvents = Rpc.make('ChatMessageEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ChatMessageRow), KeepAlive]),
}).middleware(Auth)
