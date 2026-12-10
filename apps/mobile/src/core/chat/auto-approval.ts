import { createAutoApproval } from '@tamery/chat/auto-approval'
import { Effect } from 'effect'

import type { AppServices } from '../runtime'
import { capture } from './capture'
import { chatToolRuns } from './chat-tools'
import { phoneDatabase } from './database'
import { approvalMode } from './stores'
import { toolCallClaims } from './tool-call-claim'

export const { autoApprovalsStore, autoApprove, getJudgedVerdict } =
  createAutoApproval<AppServices>({
    claims: toolCallClaims,
    host: {
      approvalMode: () => approvalMode.get(),
      beforeRun: () => Effect.void,
      capture,
      prepareWrite: phoneDatabase.prepareWrite,
    },
    toolRuns: chatToolRuns,
  })
