import { Alert02Icon, AiMagicIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { cn } from '@tamery/ui/lib/utils'
import { focusManager, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import {
  getProviderName,
  getStatusText,
} from '~/core/settings/ai-provider-description'
import { refreshAi } from '~/core/settings/refresh-ai'
import type { AiProvider, ChatBlock } from '~/core/user/ai-providers'
import {
  aiProvidersQueryOptions,
  getChatBlock,
  getChatWriters,
  useAiProviders,
} from '~/core/user/ai-providers'
import { subscriptionsQueryOptions } from '~/core/user/use-subscription'
import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'

import { agentsQuery } from '../agent/agents'

const BLOCKS = {
  'needs-plan': {
    buy: 'Upgrade to Pro',
    description:
      'Subscribe to Pro to chat with Tamery’s AI, or add your own AI provider: an API key, an OpenAI-compatible endpoint or a coding agent.',
    section: 'account',
    title: 'Choose how the chat answers',
  },
  off: {
    buy: 'Turn on Tamery credits',
    description:
      'None of your AI providers is on here. Turn Tamery credits back on in Settings → AI, or add your own provider.',
    section: 'ai',
    title: 'No AI provider can answer',
  },
  spent: {
    buy: 'Add credits',
    description:
      'You’ve used this month’s included AI budget and your credits. Add credits, or add your own AI provider to keep going.',
    section: 'ai',
    title: 'This month’s AI budget is used',
  },
} as const

// WARN(contract): Module state: Add credits leaves for Settings, which may unmount this card before checkout returns.
const buy = { clicked: false }

const RECHECK_EVERY = 3000
const RECHECK_FOR = 30_000

export const useChatAccess = () => {
  const { aiProviders, isLoading } = useAiProviders()
  const needsAgents = aiProviders.some(
    ({ enabled, kind }) => enabled && kind === 'agent'
  )
  const { data: agents } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron && needsAgents,
  })
  if (isLoading || (window.electron && needsAgents && !agents)) {
    return { block: null, failing: [] }
  }
  const writers = getChatWriters(
    aiProviders,
    window.electron ? (agents ?? []).map(({ id }) => id) : null
  )
  return {
    block: writers.length === 0 ? getChatBlock(aiProviders) : null,
    failing: writers.every(({ status }) => status) ? writers : [],
  }
}

const refreshAccess = () =>
  Promise.all([
    refreshAi(),
    queryClient.invalidateQueries({
      queryKey: subscriptionsQueryOptions.queryKey,
    }),
  ])

export const ChatBlocked = ({
  block,
  isActive = false,
  message,
  onUnblock,
  onUseAnyProvider,
}: {
  block: ChatBlock
  isActive?: boolean
  message?: string
  onUnblock?: () => void
  onUseAnyProvider?: () => void
}) => {
  const copy = BLOCKS[block]
  const where = message ? 'error' : 'composer'
  const actions = useRef<HTMLDivElement>(null)
  const properties = { block, where }

  useEffect(() => {
    posthog.capture('ai_chat_blocked_shown', { block, where })
  }, [block, where])

  const [checkedAt, setCheckedAt] = useState(() =>
    buy.clicked ? Date.now() : null
  )
  // WARN(race): Checkout finishes in another window and pays by webhook, often after the return; who can answer is rechecked for a while, so the state clears with no reload.
  useEffect(
    () =>
      focusManager.subscribe((isFocused) => {
        if (!isFocused) {
          return
        }
        if (buy.clicked) {
          setCheckedAt(Date.now())
        }
        void refreshAccess()
      }),
    []
  )
  useQuery({
    ...aiProvidersQueryOptions,
    refetchInterval: () =>
      checkedAt !== null && Date.now() - checkedAt < RECHECK_FOR
        ? RECHECK_EVERY
        : false,
  })

  // WARN(contract): A send refused while blocked is stale once the chat can answer, so it clears as this state goes.
  const unblock = useEffectEvent(() => onUnblock?.())
  useEffect(() => () => unblock(), [])

  useEffect(() => {
    if (isActive && !message) {
      actions.current?.querySelector('a')?.focus({ preventScroll: true })
    }
  }, [isActive, message])

  return (
    <div className={cn('shrink-0 px-3', !message && 'py-2')}>
      <Alert variant={message ? 'error' : undefined}>
        <HugeiconsIcon
          icon={message ? Alert02Icon : AiMagicIcon}
          strokeWidth={2}
        />
        <AlertTitle data-mask={message ? true : undefined}>
          {message ?? copy.title}
        </AlertTitle>
        {!message && <AlertDescription>{copy.description}</AlertDescription>}
        {/* WARN(engine): Kit `AlertAction` leaves room for one `xs` button, so two sit here under the text. */}
        <div
          ref={actions}
          className="col-start-2 mt-1.5 flex flex-wrap gap-1.5"
        >
          <Button
            size="xs"
            render={
              <Link
                to="/settings/$section"
                params={{ section: copy.section }}
              />
            }
            onClick={() => {
              buy.clicked = true
              posthog.capture('ai_chat_blocked_buy_clicked', properties)
            }}
          >
            {copy.buy}
          </Button>
          <Button
            size="xs"
            variant="outline"
            render={
              <Link
                to="/settings/$section"
                params={{ section: 'ai' }}
                search={{ add: 'provider' }}
              />
            }
            onClick={() =>
              posthog.capture('ai_chat_blocked_connect_clicked', properties)
            }
          >
            Add provider
          </Button>
          {onUseAnyProvider && (
            <Button size="xs" variant="outline" onClick={onUseAnyProvider}>
              Use any provider
            </Button>
          )}
        </div>
      </Alert>
    </div>
  )
}

const ChatProvidersFailing = ({ providers }: { providers: AiProvider[] }) => (
  <div className="shrink-0 px-3">
    <Alert>
      <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
      <AlertTitle>Your AI providers didn’t answer last time</AlertTitle>
      <AlertDescription>
        {providers.map((provider) => (
          <span key={provider.id} className="block">
            <span data-mask={provider.kind === 'agent' ? true : undefined}>
              {getProviderName(provider)}
            </span>
            : {getStatusText(provider)}
          </span>
        ))}
      </AlertDescription>
      <AlertAction>
        <Button
          size="xs"
          variant="outline"
          render={<Link to="/settings/$section" params={{ section: 'ai' }} />}
        >
          AI settings
        </Button>
      </AlertAction>
    </Alert>
  </div>
)

export const ChatAccessGate = ({
  children,
  isActive,
  onUnblock,
}: {
  children: ReactNode
  isActive: boolean
  onUnblock: () => void
}) => {
  const { block, failing } = useChatAccess()
  const wasBlocked = useRef(!!block)
  // WARN(contract): The models no provider served while blocked are stale once the chat can answer; refetched only as the block lifts, never on unmount.
  useEffect(() => {
    if (wasBlocked.current && !block) {
      void refreshAi()
    }
    wasBlocked.current = !!block
  }, [block])
  if (block) {
    return (
      <ChatBlocked block={block} isActive={isActive} onUnblock={onUnblock} />
    )
  }
  return (
    <>
      {failing.length > 0 && <ChatProvidersFailing providers={failing} />}
      {children}
    </>
  )
}
