import type { AppUIMessage } from '@tamery/ai/message'
import type { ToolUIPart } from 'ai'

import type { ChatSession } from '../session/use-chat-session'

export type ChatToolPart = Extract<AppUIMessage['parts'][number], ToolUIPart>

export interface ToolPartActions {
  decide?: ChatSession['decide']
  isLive: boolean
  skipped?: {
    ran: ReadonlySet<string>
    run: ChatSession['runSkipped']
  }
}
