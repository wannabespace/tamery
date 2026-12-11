import { toolKind } from '@tamery/ai/agent/acp-chunks'
import { Button } from '@tamery/ui/components/button'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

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
        mutationFn: async (approved: boolean) => {
          if (
            !(await window.electron?.acp.answer({ approved, id: approvalId }))
          ) {
            throw new Error('This request has already ended.')
          }
        },
        mutationKey: ['electron', 'acp-answer'],
        onError: (error) => toast.error(error.message),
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
