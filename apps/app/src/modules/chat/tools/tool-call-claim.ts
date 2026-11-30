import { v7 } from 'uuid'

import { orpc } from '~/lib/orpc'

const WINDOW_ID = v7()

export const claimToolCall = (
  chatId: string,
  toolCallId: string,
  kind: 'change' | 'read'
) =>
  orpc.ai.claimToolCall
    .call(
      { chatId, kind, toolCallId, windowId: WINDOW_ID },
      { context: { silent: true } }
    )
    .catch(() => true)
