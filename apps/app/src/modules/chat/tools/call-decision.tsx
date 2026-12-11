import { Button } from '@tamery/ui/components/button'
import { useMutation } from '@tanstack/react-query'
import { useSubscription } from 'seitu/react'

import { decidedElsewhereStore } from '../session/chat-client'
import { runningCallsStore } from './waiting-calls'

export const useWaitingCall = (toolCallId: string) => ({
  isDecidedElsewhere: useSubscription(decidedElsewhereStore, {
    selector: (calls) => !!calls[toolCallId],
  }),
  isRunning: useSubscription(runningCallsStore, {
    selector: (calls) => !!calls[toolCallId],
  }),
})

export const CallDecision = ({
  canRun,
  onDecide,
}: {
  canRun: boolean
  onDecide: (approved: boolean) => Promise<void>
}) => {
  const { isPending, mutate } = useMutation({ mutationFn: onDecide })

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
      {canRun && (
        <Button size="xs" disabled={isPending} onClick={() => mutate(true)}>
          Run
        </Button>
      )}
    </>
  )
}
