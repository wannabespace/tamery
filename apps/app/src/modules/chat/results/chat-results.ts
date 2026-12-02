import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { isToolUIPart } from 'ai'

export const getShownSet = (sets: ChatTools['query']['output']) =>
  sets.findLast(({ columns }) => columns.length > 0)

export const findChatResult = (
  messages: AppUIMessage[],
  toolCallId: string
) => {
  const part = messages
    .flatMap(({ parts }) => parts)
    .find(
      (candidate) =>
        isToolUIPart(candidate) && candidate.toolCallId === toolCallId
    )
  const set =
    part &&
    (part.type === 'tool-query' || part.type === 'tool-execute') &&
    part.state === 'output-available'
      ? getShownSet(part.output)
      : undefined
  if (!set) {
    throw new Error(
      `No query result "${toolCallId}" in this chat. Run the query again and use that one.`
    )
  }
  return set
}
