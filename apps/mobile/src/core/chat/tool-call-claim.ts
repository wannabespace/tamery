import { createToolCallClaims } from '@tamery/chat/claims'

import { getUnreachableReason } from './reachability'

export const { decidedElsewhereStore, heldToolCallsStore, toolCallClaims } =
  createToolCallClaims({
    unreachableReason: getUnreachableReason,
  })
