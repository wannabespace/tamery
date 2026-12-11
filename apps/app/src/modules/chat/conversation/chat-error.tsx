import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert,
  AlertDescription,
  AlertFooter,
  AlertTitle,
} from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { Effect, Predicate } from 'effect'
import { useEffect, useEffectEvent, useRef } from 'react'
import { useSubscription } from 'seitu/react'

import { Link } from '~/components/link'
import { posthog } from '~/core/analytics/posthog'
import { getRpcFailure } from '~/core/api/errors'
import {
  getChatBlock,
  isChatBlockError,
  useAiProviders,
} from '~/core/user/ai-providers'
import { isServerError } from '~/utils/error'

import { chatActions } from '../list/chat-actions'
import {
  chatProviderPinsValue,
  getPinnedProvider,
  modelPickerOpenStore,
} from '../stores'
import { ChatBlocked, forgetCheckout, useChatAccess } from './chat-blocked'

const ChatErrorText = ({ error }: { error: Error }) => {
  const failure = getRpcFailure(error)
  if (
    failure === 'unreached' ||
    (failure === 'answered' && !navigator.onLine)
  ) {
    return (
      <>
        <AlertTitle>Couldn’t reach Tamery</AlertTitle>
        <AlertDescription>
          Check your internet connection, then retry.
        </AlertDescription>
      </>
    )
  }
  if (isServerError(error) || !error.message) {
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
  const { block, failing } = useChatAccess()
  const isBlocked = !!block
  const unpin =
    pinned &&
    (() => {
      Effect.runSync(chatActions.pinProvider(chatId, null))
      onRetry()
    })
  const isSpent = Predicate.isTagged(error, 'AiBudgetSpent')
  const isPaidFor =
    isSpent &&
    aiProviders.some(
      ({ enabled, kind, status }) => kind === 'tamery' && enabled && !status
    )
  const wasPaidFor = useRef(isPaidFor)
  const lift = useEffectEvent(() => {
    forgetCheckout()
    onClear()
  })
  // WARN(contract): A refusal is stale once credits pay, so it clears as they start to; one that credits already paid for at mount stays a plain error.
  useEffect(() => {
    if (!wasPaidFor.current && isPaidFor) {
      lift()
    }
    wasPaidFor.current = isPaidFor
  }, [isPaidFor])
  if (isChatBlockError(error) && !isPaidFor) {
    return (
      !isBlocked && (
        <ChatBlocked
          block={isSpent ? 'spent' : getChatBlock(aiProviders)}
          message={error.message}
          onRetry={onRetry}
          onUseAnyProvider={unpin}
        />
      )
    )
  }
  const isUnavailable =
    failing.length > 0 ||
    Predicate.isTagged(error, 'AgentLimited') ||
    Predicate.isTagged(error, 'ModelUnavailable') ||
    Predicate.isTagged(error, 'PinnedProviderUnavailable')
  return (
    <div className="shrink-0 px-3">
      <Alert variant="error">
        <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
        <ChatErrorText error={error} />
        <AlertFooter>
          {isUnavailable && (
            <Button
              size="xs"
              variant="outline"
              render={
                <Link to="/settings/$section" params={{ section: 'ai' }} />
              }
              onClick={() =>
                posthog.capture('ai_providers_link_opened', { where: 'error' })
              }
            >
              AI settings
            </Button>
          )}
          {isUnavailable && (
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                posthog.capture('ai_chat_model_picker_opened', {
                  where: 'error',
                })
                modelPickerOpenStore(chatId).set(true)
              }}
            >
              Change model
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
        </AlertFooter>
      </Alert>
    </div>
  )
}
