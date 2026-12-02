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
import { useSubscription } from 'seitu/react'

import {
  getChatBlock,
  isChatBlockError,
  useAiProviders,
} from '~/core/user/ai-providers'
import { posthog } from '~/lib/posthog'
import { isServerError } from '~/utils/error'

import { chatActions } from '../list/chat-actions'
import { chatProviderPinsValue, getPinnedProvider } from '../stores'
import { ChatBlocked, useChatAccess } from './chat-blocked'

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
  chatId,
  error,
  onClear,
  onRetry,
}: {
  chatId: string
  error: Error
  onClear: () => void
  onRetry: () => void
}) => {
  const { aiProviders } = useAiProviders()
  const pinned = getPinnedProvider(
    aiProviders,
    chatId,
    useSubscription(chatProviderPinsValue)
  )
  const isBlocked = !!useChatAccess().block
  const unpin =
    pinned &&
    (() => {
      chatActions.pinProvider(chatId, pinned, false)
      onRetry()
    })
  if (isChatBlockError(error)) {
    const isSpent = hasErrorCode(error, 'AI_BUDGET_SPENT')
    const creditsPay = aiProviders.some(
      ({ enabled, kind, status }) => kind === 'tamery' && enabled && !status
    )
    return (
      !isBlocked &&
      !(isSpent && creditsPay) && (
        <ChatBlocked
          block={isSpent ? 'spent' : getChatBlock(aiProviders)}
          message={error.message}
          onUnblock={onClear}
          onUseAnyProvider={unpin}
        />
      )
    )
  }
  return (
    <div className="shrink-0 px-3">
      <Alert variant="error">
        <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
        <ChatErrorText error={error} />
        {/* WARN(engine): Kit `AlertAction` leaves room for one `xs` button, so two sit here under the text. */}
        <div className="col-start-2 mt-1.5 flex gap-1.5">
          {hasErrorCode(error, 'MODEL_UNAVAILABLE') && (
            <Button
              size="xs"
              variant="outline"
              render={
                <Link to="/settings/$section" params={{ section: 'ai' }} />
              }
              onClick={() => posthog.capture('ai_providers_link_opened')}
            >
              AI settings
            </Button>
          )}
          {unpin && (
            <Button size="xs" variant="outline" onClick={unpin}>
              Use any provider
            </Button>
          )}
          <Button size="xs" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        </div>
      </Alert>
    </div>
  )
}
