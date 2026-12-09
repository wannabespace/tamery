import { createToolCallClaims } from '@tamery/chat/claims'

import { getUnreachableReason } from './reachability'

export { NOT_RESUMED } from '@tamery/chat/claims'

export const {
  decidedElsewhereStore,
  heldToolCallsStore,
  onHeldCall,
  toolCallClaims,
} = createToolCallClaims({ unreachableReason: getUnreachableReason })
