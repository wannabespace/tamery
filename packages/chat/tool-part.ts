import type { AppUIMessage } from '@tamery/ai/message'
import type { ToolUIPart } from 'ai'

export type ChatToolPart = Extract<AppUIMessage['parts'][number], ToolUIPart>
