import { Layer } from 'effect'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { ChatPersist } from './persist'
import { ChatSession } from './session'
import { ChatSuggestion } from './suggestion'
import { ChatTitle } from './title'
import { ChatTurn } from './turn'

export { Attachments } from './attachments'
export { ChatCompaction } from './compaction'
export { chatErrors } from './errors'
export { ChatPersist } from './persist'
export { ChatSession } from './session'
export { ChatSuggestion } from './suggestion'
export { ChatTitle } from './title'
export { ChatTurn } from './turn'

export const chatLayer = ChatTurn.layer.pipe(
  Layer.provideMerge(ChatTitle.layer),
  Layer.provideMerge(ChatSuggestion.layer),
  Layer.provideMerge(ChatSession.layer),
  Layer.provideMerge(Attachments.layer),
  Layer.provideMerge(ChatPersist.layer),
  Layer.provideMerge(ChatCompaction.layer)
)
