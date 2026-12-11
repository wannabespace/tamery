import { toolKind } from '@tamery/ai/agent/acp-chunks'
import { Button } from '@tamery/ui/components/button'
import { useMutation } from '@tanstack/react-query'

import { trackMutation } from '~/core/api/query-client'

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
      (approved) => ({ approved, kind: toolKind(kind) ?? 'other' }),
      {
        mutationFn: async (approved: boolean) =>
          await window.electron?.acp.answer({ approved, id: approvalId }),
        mutationKey: ['electron', 'acp-answer'],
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
