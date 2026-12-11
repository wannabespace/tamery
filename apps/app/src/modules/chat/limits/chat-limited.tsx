import { PauseIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { LimitWait } from '@tamery/chat/limit-waits'
import {
  Alert,
  AlertDescription,
  AlertFooter,
  AlertTitle,
} from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { isToday } from 'date-fns'
import { Effect } from 'effect'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { getProviderName } from '~/core/settings/ai-provider-description'
import { useAiProviders } from '~/core/user/ai-providers'
import { formatResetTime } from '~/utils/reset-time'

import { chatActions } from '../list/chat-actions'
import { chatProviderPinsValue, modelPickerOpenStore } from '../stores'
import { useModelSwitch } from './use-model-switch'
import { acceptWait, skipProvider, stopWaiting } from './waits'

const formatTime = (time: number) =>
  `${isToday(time) ? 'at' : 'on'} ${formatResetTime(time)}`

const getPlan = (
  { isAccepted, resetsAt, resumeAt }: LimitWait,
  isPinned: boolean
) => {
  const goesOn = resetsAt
    ? `The chat goes on when the limit resets ${formatTime(resetsAt)}.`
    : `The chat tries again ${formatTime(resumeAt)}.`
  return isAccepted
    ? goesOn
    : `${goesOn} To go on now, ${isPinned ? 'use any provider' : 'change the model'}.`
}

export const ChatLimited = ({
  chatId,
  onGoOn,
  wait,
}: {
  chatId: string
  onGoOn: () => void
  wait: LimitWait
}) => {
  const { aiProviders } = useAiProviders()
  const limited = aiProviders.find(({ id }) => id === wait.providerId)
  const isPinned = useSubscription(chatProviderPinsValue, {
    selector: (pins) => pins[chatId] === wait.providerId,
  })
  const goOn = () => {
    posthog.capture('ai_chat_limit_switched')
    skipProvider(chatId, wait)
    onGoOn()
  }
  useModelSwitch(chatId, goOn)

  return (
    <div className="shrink-0 px-3">
      <Alert>
        <HugeiconsIcon icon={PauseIcon} strokeWidth={2} />
        <AlertTitle>
          {limited && limited.kind !== 'tamery' ? (
            <>
              {wait.isAccepted && 'Waiting: '}
              <span data-mask>{getProviderName(limited)}</span> hit its limit
            </>
          ) : (
            'This chat hit a limit'
          )}
        </AlertTitle>
        <AlertDescription>{getPlan(wait, isPinned)}</AlertDescription>
        <AlertFooter>
          {!wait.isAccepted && (
            <Button
              size="xs"
              onClick={() => {
                posthog.capture('ai_chat_limit_wait_accepted')
                acceptWait(chatId)
              }}
            >
              Wait until reset
            </Button>
          )}
          {isPinned ? (
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                Effect.runSync(chatActions.pinProvider(chatId, null))
                goOn()
              }}
            >
              Use any provider
            </Button>
          ) : (
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                posthog.capture('ai_chat_model_picker_opened', {
                  where: 'limit',
                })
                modelPickerOpenStore(chatId).set(true)
              }}
            >
              Change model
            </Button>
          )}
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              posthog.capture('ai_chat_limit_wait_stopped')
              stopWaiting(chatId)
            }}
          >
            Don’t wait
          </Button>
        </AlertFooter>
      </Alert>
    </div>
  )
}
