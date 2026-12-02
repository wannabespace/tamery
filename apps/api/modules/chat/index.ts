import { Layer } from 'effect'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { ChatPersist } from './persist'
import { ChatSession } from './session'
import { ChatTurn } from './turn'

export { Attachments } from './attachments'

export const chatLayer = ChatTurn.layer.pipe(
  Layer.provideMerge(ChatSession.layer),
  Layer.provideMerge(Attachments.layer),
  Layer.provideMerge(ChatPersist.layer),
  Layer.provideMerge(ChatCompaction.layer)
)
