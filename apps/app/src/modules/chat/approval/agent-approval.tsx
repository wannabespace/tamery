import { Button } from '@tamery/ui/components/button'
import { useMutation } from '@tanstack/react-query'

import { trackMutation } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'

export const AgentApproval = ({
  approvalId,
  kind,
}: {
  approvalId: string
  kind: string
}) => {
  const { isPending, mutate } = useMutation(
    trackMutation(
      'acp_permission_answered',
      (approved) => ({ approved, kind }),
      {
        mutationFn: async (approved: boolean) => {
          const answer = { approved, id: approvalId }
          // WARN(contract): An ask this computer does not hold came from an agent on another one, through the API.
          if (!(await window.electron?.acp.answer(answer))) {
            await rpc.AnswerAgentAsk.call(answer)
          }
        },
        mutationKey: ['api', 'acp-answer'],
      }
    )
  )

  return (
    <>
      <Button
        size="xs"
        variant="ghost-muted"
        disabled={isPending}
        onClick={() => mutate(false)}
      >
        Decline
      </Button>
      <Button size="xs" disabled={isPending} onClick={() => mutate(true)}>
        Allow
      </Button>
    </>
  )
}
