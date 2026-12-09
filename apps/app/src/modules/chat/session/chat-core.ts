import { createChatSession } from '@tamery/chat/session'

import { posthog } from '~/core/analytics/posthog'
import type { AppServices } from '~/core/runtime/runtime'
import { runtime } from '~/core/runtime/runtime'

import { autoApprove } from '../approval/auto-approval'
import { chatToolRuns } from '../tools/chat-tools'
import { heldToolCallsStore, toolCallClaims } from '../tools/tool-call-claim'
import { getChatInstance } from './chat-instance'

export const { useChatCore } = createChatSession<AppServices>({
  autoApprove,
  capture: (event, properties) => posthog.capture(event, properties),
  claims: toolCallClaims,
  getInstance: getChatInstance,
  heldToolCallsStore,
  runtime,
  toolRuns: chatToolRuns,
})
