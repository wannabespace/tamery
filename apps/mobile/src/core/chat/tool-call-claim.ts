import { createToolCallClaims } from '@tamery/chat/claims'

import { getUnreachableReason } from './reachability'

export const { heldToolCallsStore, toolCallClaims } = createToolCallClaims({
  unreachableReason: getUnreachableReason,
})
