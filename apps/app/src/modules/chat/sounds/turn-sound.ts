import type { AppUIMessage } from '@tamery/ai/message'
import { awaitsUser } from '@tamery/ai/message'
import { safeStorage } from '@tamery/shared/ai/safe-storage'

import { getTurnEnd } from '../chat-links/chat-status'

export const getTurnSound = ({
  approvalMode,
  isSubagent,
  ...turn
}: {
  approvalMode: 'ask' | 'auto'
  isAbort: boolean
  isError: boolean
  isSubagent: boolean
  message: AppUIMessage
}) => {
  const ended = getTurnEnd(turn)
  if (ended === 'failed') {
    return 'error'
  }
  if (ended === 'done' && !isSubagent) {
    return 'success'
  }
  if (ended !== 'waiting') {
    return null
  }
  const waiting = turn.message.parts.filter(awaitsUser)
  if (waiting.some(({ type }) => type === 'tool-ask_user')) {
    return 'notification'
  }
  // WARN(sync): In Auto a plain `execute` waits for Run only when the judge cannot rate it, and `createAutoApproval` plays that sound.
  return waiting.some(
    (part) =>
      part.type !== 'tool-execute' ||
      approvalMode === 'ask' ||
      safeStorage.names(part.input?.statement ?? '').length > 0
  )
    ? 'warning'
    : null
}
