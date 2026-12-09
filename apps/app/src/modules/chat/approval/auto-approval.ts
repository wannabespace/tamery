import { createAutoApproval } from '@tamery/chat/auto-approval'
import { Effect } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
import type { AppServices } from '~/core/runtime/runtime'

import { approvalModeValue } from '../stores'
import { chatToolRuns } from '../tools/chat-tools'
import { toolCallClaims } from '../tools/tool-call-claim'

// WARN(race): Cancel the estimate before a run: the pool holds one connection.
export const estimateKey = (toolCallId: string) => [
  'agent-estimate',
  toolCallId,
]

export const { autoApprovalsStore, autoApprove, getJudgedVerdict } =
  createAutoApproval<AppServices>({
    claims: toolCallClaims,
    host: {
      approvalMode: () => approvalModeValue.get(),
      beforeRun: (toolCallId) =>
        Effect.promise(() =>
          queryClient.cancelQueries({ queryKey: estimateKey(toolCallId) })
        ),
      capture: (event, properties) => posthog.capture(event, properties),
      prepareWrite: agentDatabase.prepareWrite,
    },
    toolRuns: chatToolRuns,
  })
