import type { AppMessagePart, AppUIMessage } from '@tamery/ai/message'
import type { ToolUIPart } from 'ai'
import { isToolUIPart } from 'ai'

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

const USER_ANSWERED = new Set(['tool-ask_user', 'tool-execute'])

// oxlint-disable-next-line tamery/no-comments
// A read is still `input-available` while the window runs it: only a change or a question waits for the user.
export const awaitsUser = (part: AppMessagePart) =>
  isToolUIPart(part) &&
  USER_ANSWERED.has(part.type) &&
  part.state === 'input-available'
