import type { AppMessagePart, AppUIMessage } from '@tamery/ai/message'
import { waitsForUser } from '@tamery/ai/message'
import type { ToolUIPart } from 'ai'
import { getToolName, isToolUIPart } from 'ai'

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

export const awaitsUser = (part: AppMessagePart) =>
  isToolUIPart(part) &&
  !part.providerExecuted &&
  part.state === 'input-available' &&
  waitsForUser(getToolName(part))
