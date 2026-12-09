import type { ChatSession } from '../session/use-chat-session'

export interface ToolPartActions {
  decide?: ChatSession['decide']
  isLive: boolean
  skipped?: {
    ran: ReadonlySet<string>
    run: ChatSession['runSkipped']
  }
}
