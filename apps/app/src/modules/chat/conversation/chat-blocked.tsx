import { Alert02Icon, AiMagicIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert,
  AlertDescription,
  AlertFooter,
  AlertTitle,
} from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { cn } from '@tamery/ui/utils/cn'
import { focusManager, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { Link } from '~/components/link'
import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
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

import { useReachableAgentIds } from '../agent/agents'

const BLOCKS = {
  'needs-plan': {
    buy: 'Upgrade to Pro',
    description: window.electron
      ? 'Subscribe to Pro to chat with Tamery’s AI, or add your own AI provider: an API key, an OpenAI-compatible endpoint or a coding agent.'
      : 'Subscribe to Pro to chat with Tamery’s AI, or add your own AI provider: an API key or an OpenAI-compatible endpoint.',
    section: 'billing',
    title: 'Choose how the chat answers',
  },
  off: {
    buy: 'Turn on Tamery credits',
    description:
      'None of your AI providers is on here. Turn Tamery credits back on in Settings → AI, or add your own provider.',
    section: 'ai',
    title: 'No AI provider can answer',
  },
  offline: {
    buy: 'Open Settings → AI',
    description:
      'Your coding agent answers through the Tamery desktop app on the computer you added it on, and that computer is offline. Open Tamery there, or turn on another provider.',
    section: 'ai',
    title: 'Your computer is offline',
  },
  spent: {
    buy: 'Add credits',
    description:
      'You’ve used this month’s included AI budget and your credits. Add credits, or add your own AI provider to keep going.',
    section: 'billing',
    title: 'This month’s AI budget is used',
  },
} as const

// WARN(contract): Module state: Add credits leaves for Settings, which may unmount this card before checkout returns.
const buy = { clicked: false }

export const forgetCheckout = () => {
  buy.clicked = false
}

const RECHECK_EVERY = 3000
const RECHECK_FOR = 30_000

export const useChatAccess = () => {
  const { aiProviders, isLoading } = useAiProviders()
  const agentIds = useReachableAgentIds(aiProviders)
  if (isLoading || agentIds === undefined) {
    return { block: null, failing: [] }
  }
  const writers = getChatWriters(aiProviders, agentIds)
  return {
    block: writers.length === 0 ? getChatBlock(aiProviders, agentIds) : null,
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
  onRetry,
  onUseAnyProvider,
}: {
  block: ChatBlock
  isActive?: boolean
  message?: string
  onRetry?: () => void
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
  // WARN(race): Checkout pays by webhook, often after the return, so access is rechecked for a while; Electron focus never reaches `focusManager`.
  useEffect(() => {
    const refresh = (isFocused: boolean) => {
      if (!isFocused) {
        return
      }
      if (buy.clicked) {
        setCheckedAt(Date.now())
      }
      void refreshAccess()
    }
    const stopTab = focusManager.subscribe(refresh)
    const stopWindow = window.electron?.app.onFocusChange(refresh)
    return () => {
      stopTab()
      stopWindow?.()
    }
  }, [])
  useQuery({
    ...aiProvidersQueryOptions,
    refetchInterval: () =>
      checkedAt !== null && Date.now() - checkedAt < RECHECK_FOR
        ? RECHECK_EVERY
        : false,
  })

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
        <AlertFooter ref={actions}>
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
          {onRetry && (
            <Button size="xs" variant="outline" onClick={onRetry}>
              Retry
            </Button>
          )}
          {onUseAnyProvider && (
            <Button size="xs" variant="outline" onClick={onUseAnyProvider}>
              Use any provider
            </Button>
          )}
        </AlertFooter>
      </Alert>
    </div>
  )
}

const ChatProvidersFailing = ({ providers }: { providers: AiProvider[] }) => (
  <div className="shrink-0 px-3">
    <Alert>
      <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
      <AlertTitle>Your AI providers can’t answer right now</AlertTitle>
      <AlertDescription>
        {providers.map((provider) => (
          <span key={provider.id} className="block">
            <span data-mask={provider.name ? true : undefined}>
              {getProviderName(provider)}
            </span>
            : {getStatusText(provider)}
          </span>
        ))}
      </AlertDescription>
      <AlertFooter>
        <Button
          size="xs"
          variant="outline"
          render={<Link to="/settings/$section" params={{ section: 'ai' }} />}
          onClick={() =>
            posthog.capture('ai_providers_link_opened', { where: 'failing' })
          }
        >
          AI settings
        </Button>
      </AlertFooter>
    </Alert>
  </div>
)

export const ChatAccessGate = ({
  children,
  hasError,
  isActive,
  isWorking,
  onUnblock,
}: {
  children: ReactNode
  hasError: boolean
  isActive: boolean
  isWorking: boolean
  onUnblock: () => void
}) => {
  const { block, failing } = useChatAccess()
  const isBlocked = !!block && !isWorking
  const wasBlocked = useRef(!!block)
  const lift = useEffectEvent(() => {
    forgetCheckout()
    void refreshAi()
    onUnblock()
  })
  // WARN(contract): A refused send and the models no provider served are stale once the chat can answer; cleared as the block lifts, never on unmount.
  useEffect(() => {
    if (wasBlocked.current && !block) {
      lift()
    }
    wasBlocked.current = !!block
  }, [block])
  if (isBlocked) {
    return <ChatBlocked block={block} isActive={isActive} />
  }
  return (
    <>
      {failing.length > 0 && !hasError && (
        <ChatProvidersFailing providers={failing} />
      )}
      {children}
    </>
  )
}
