import { Button } from '@tamery/ui/components/button'
import { useMutation } from '@tanstack/react-query'

import { posthog } from '~/lib/posthog'

export const AgentApproval = ({
  approvalId,
  kind,
}: {
  approvalId: string
  kind: string
}) => {
  const { isPending, mutate } = useMutation({
    mutationFn: async (approved: boolean) => {
      posthog.capture('acp_permission_answered', { approved, kind })
      await window.electron?.acp.answer({ approved, id: approvalId })
    },
  })

  return (
    <>
      <Button
        autoFocus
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
