import { ComputerIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'

import type { ChatSession } from '../session/use-chat-session'

export const ChatUnreachable = ({
  calls,
}: {
  calls: ChatSession['pendingCalls']
}) =>
  calls.reasons.length > 0 && (
    <div className="shrink-0 px-3">
      <Alert variant="error">
        <HugeiconsIcon icon={ComputerIcon} strokeWidth={2} />
        <AlertTitle>
          The agent is waiting for a connection it cannot reach here
        </AlertTitle>
        <AlertDescription>
          {calls.reasons.map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
        </AlertDescription>
        <AlertAction>
          <Button size="xs" variant="outline" onClick={() => calls.retry()}>
            Try again
          </Button>
        </AlertAction>
      </Alert>
    </div>
  )
