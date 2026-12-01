import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { hasErrorCode } from '@tamery/shared/orpc-error'
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { Link } from '@tanstack/react-router'

import { posthog } from '~/lib/posthog'
import { isServerError } from '~/utils/error'

const ChatErrorText = ({ error }: { error: Error }) => {
  if (error instanceof TypeError) {
    return (
      <>
        <AlertTitle>Couldn’t reach Tamery</AlertTitle>
        <AlertDescription>
          Check your internet connection, then retry.
        </AlertDescription>
      </>
    )
  }
  if (isServerError(error)) {
    return (
      <>
        <AlertTitle>Tamery couldn’t answer</AlertTitle>
        <AlertDescription>
          Something went wrong on our side. Retry in a moment.
        </AlertDescription>
      </>
    )
  }
  return <AlertTitle data-mask>{error.message}</AlertTitle>
}

export const ChatError = ({
  error,
  onRetry,
}: {
  error: Error
  onRetry: () => void
}) => (
  <div className="shrink-0 px-3">
    <Alert variant="error">
      <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
      <ChatErrorText error={error} />
      {/* WARN(engine): Kit `AlertAction` leaves room for one `xs` button, so two sit here under the text. */}
      <div className="col-start-2 mt-1.5 flex gap-1.5">
        {(hasErrorCode(error, 'NO_AI_PROVIDER') ||
          hasErrorCode(error, 'MODEL_UNAVAILABLE')) && (
          <Button
            size="xs"
            variant="outline"
            render={<Link to="/settings/$section" params={{ section: 'ai' }} />}
            onClick={() => posthog.capture('ai_providers_link_opened')}
          >
            AI settings
          </Button>
        )}
        {hasErrorCode(error, 'AI_BUDGET_SPENT') && (
          <Button
            size="xs"
            variant="outline"
            render={<Link to="/settings/$section" params={{ section: 'ai' }} />}
            onClick={() => posthog.capture('ai_credits_link_opened')}
          >
            Add credits
          </Button>
        )}
        {!hasErrorCode(error, 'AI_BUDGET_SPENT') &&
          !hasErrorCode(error, 'NO_AI_PROVIDER') && (
            <Button size="xs" variant="outline" onClick={onRetry}>
              Retry
            </Button>
          )}
      </div>
    </Alert>
  </div>
)
