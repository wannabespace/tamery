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
import { NOT_RESUMED } from '../tools/tool-call-claim'

export const ChatUnreachable = ({
  calls,
  onContinue,
}: {
  calls: ChatSession['pendingCalls']
  onContinue: () => void
}) =>
  calls.reasons.length > 0 && (
    <div className="shrink-0 px-3">
      <Alert variant="error">
        <HugeiconsIcon icon={ComputerIcon} strokeWidth={2} />
        <AlertTitle>
          The agent is waiting for a step it cannot run here
        </AlertTitle>
        <AlertDescription>
          {calls.reasons.map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
        </AlertDescription>
        {calls.reasons.some((reason) => reason !== NOT_RESUMED) ? (
          <AlertAction>
            <Button size="xs" variant="outline" onClick={() => calls.retry()}>
              Try again
            </Button>
          </AlertAction>
        ) : (
          <AlertAction>
            <Button size="xs" variant="outline" onClick={onContinue}>
              Continue
            </Button>
          </AlertAction>
        )}
      </Alert>
    </div>
  )
