import { createChatSession } from '@tamery/chat/session'

import { runtime } from '../runtime'
import { autoApprove } from './auto-approval'
import { capture } from './capture'
import { getChatInstance } from './chat-instance'
import { chatToolRuns } from './chat-tools'
import { heldToolCallsStore, toolCallClaims } from './tool-call-claim'

export const { useChatCore } = createChatSession({
  autoApprove,
  capture,
  claims: toolCallClaims,
  getInstance: getChatInstance,
  heldToolCallsStore,
  runtime,
  toolRuns: chatToolRuns,
})
