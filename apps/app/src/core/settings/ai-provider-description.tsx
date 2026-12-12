import {
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  TAMERY_CREDITS,
} from '@tamery/shared/ai/provider'
import { format } from 'date-fns'

import type { AiProvider } from '~/core/user/ai-providers'
import { AGENT_REACH_HINT } from '~/modules/chat/agent/agents'
import { formatResetTime } from '~/utils/reset-time'

import type { ProviderLimit } from './provider-limit'
import { isLimitReached } from './provider-limit'

export const getProviderName = (provider: AiProvider) => {
  switch (provider.kind) {
    case 'agent': {
      return provider.name
    }
    case 'endpoint': {
      return provider.name ?? CUSTOM_ENDPOINT
    }
    case 'tamery': {
      return TAMERY_CREDITS
    }
    default: {
      return provider.name ?? AI_KEY_PROVIDERS[provider.kind]
    }
  }
}

export const getStatusLabel = (provider: AiProvider) => {
  if (!provider.enabled) {
    return 'Off'
  }
  switch (provider.status) {
    case 'invalid': {
      return provider.kind === 'endpoint'
        ? 'Refused the request'
        : 'The key stopped working'
    }
    case 'limited': {
      return provider.kind === 'tamery' ? 'Out of credits' : 'Hit its limit'
    }
    case 'needs-plan': {
      return 'Needs a Pro plan'
    }
    case 'unavailable': {
      return 'Didn’t answer'
    }
    default: {
      return null
    }
  }
}

export const getStatusText = (provider: AiProvider) => {
  const at = provider.statusAt && format(provider.statusAt, 'MMM d, HH:mm')
  switch (provider.status) {
    case 'invalid': {
      if (provider.kind === 'agent') {
        return `Isn’t signed in${at ? ` on ${at}` : ''}. Sign in with its own tool in a terminal; tried again on each message.`
      }
      return provider.kind === 'endpoint'
        ? 'Refused the request. Check the address and model with Edit.'
        : 'The key stopped working. Paste a new one with Edit to use this provider again.'
    }
    case 'limited': {
      return provider.kind === 'tamery'
        ? 'Out of Tamery credits for now.'
        : `Hit its limit${at ? ` on ${at}` : ''}. Tried again on each message.`
    }
    case 'needs-plan': {
      return 'Needs a Pro plan, so it’s skipped for now.'
    }
    case 'unavailable': {
      return `Didn’t answer${at ? ` on ${at}` : ''}. Tried again on each message.`
    }
    default: {
      return null
    }
  }
}

export type AgentReach = 'checking' | 'here' | 'offline' | 'online'

const getDetails = (provider: AiProvider, reach: AgentReach) => {
  switch (provider.kind) {
    case 'tamery': {
      return 'Every model, paid with your plan and Tamery credits'
    }
    case 'endpoint': {
      return (
        <>
          <span data-mask>
            {provider.baseUrl && URL.parse(provider.baseUrl)?.host} ·{' '}
            {provider.model}
          </span>
          , answers Auto
        </>
      )
    }
    case 'agent': {
      if (reach === 'checking') {
        return 'Looking for the computer it runs on…'
      }
      if (reach === 'offline') {
        return `Not reachable here. ${AGENT_REACH_HINT}`
      }
      const where = reach === 'here' ? 'this computer' : 'another computer'
      return provider.family
        ? `${provider.family} models, on ${where}`
        : `Answers Auto, on ${where}`
    }
    default: {
      return (
        <>
          Key ending in{' '}
          <span data-mask className="font-mono">
            {provider.end}
          </span>
          {provider.kind === 'openrouter'
            ? ', every model'
            : `, ${AI_KEY_PROVIDERS[provider.kind]} models`}
        </>
      )
    }
  }
}

// WARN(contract): Limits just read win over the status, which is as of the last message; a key or credits may run out elsewhere, so only an agent's clear it.
const getCurrentText = (
  provider: AiProvider,
  limits: ProviderLimit[] | null
) => {
  const reached =
    provider.kind === 'tamery' ? undefined : limits?.find(isLimitReached)
  if (reached) {
    return `${reached.label} reached.${
      reached.resetsAt === null
        ? ''
        : ` Resets ${formatResetTime(reached.resetsAt)}.`
    }`
  }
  return provider.kind === 'agent' &&
    provider.status === 'limited' &&
    limits?.length
    ? null
    : getStatusText(provider)
}

export const getProviderDescription = (
  provider: AiProvider,
  reach: AgentReach,
  limits: ProviderLimit[] | null
) =>
  (provider.enabled && getCurrentText(provider, limits)) ||
  getDetails(provider, reach)
