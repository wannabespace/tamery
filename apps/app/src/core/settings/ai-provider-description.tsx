import {
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  TAMERY_CREDITS,
} from '@tamery/shared/ai-provider'
import { FREE_CHAT_TURNS_PER_DAY } from '@tamery/shared/usage'
import { format } from 'date-fns'

import type { AiProvider } from '~/core/user/ai-providers'

export const getProviderName = (provider: AiProvider) => {
  switch (provider.kind) {
    case 'agent': {
      return provider.name
    }
    case 'endpoint': {
      return CUSTOM_ENDPOINT
    }
    case 'tamery': {
      return TAMERY_CREDITS
    }
    default: {
      return AI_KEY_PROVIDERS[provider.kind]
    }
  }
}

const getStatusText = (provider: AiProvider) => {
  const at = provider.statusAt && format(provider.statusAt, 'MMM d, HH:mm')
  switch (provider.status) {
    case 'invalid': {
      return 'The key stopped working. Replace it to use this provider again.'
    }
    case 'limited': {
      return provider.kind === 'tamery'
        ? `Out of Tamery credits, so Low cost models answer ${FREE_CHAT_TURNS_PER_DAY} free replies a day.`
        : `Hit its limit${at ? ` on ${at}` : ''}. Tried again on each message.`
    }
    case 'needs-plan': {
      return `Low cost models, ${FREE_CHAT_TURNS_PER_DAY} free replies a day. Pro pays for every model.`
    }
    case 'unavailable': {
      return `Didn’t answer${at ? ` on ${at}` : ''}. Tried again on each message.`
    }
    default: {
      return null
    }
  }
}

const getDetails = (provider: AiProvider, isLocal: boolean) => {
  switch (provider.kind) {
    case 'tamery': {
      return 'Every model, paid with your plan and Tamery credits'
    }
    case 'endpoint': {
      return (
        <>
          <span data-mask>
            {provider.host} · {provider.model}
          </span>
          , answers Auto
        </>
      )
    }
    case 'agent': {
      if (!window.electron) {
        return 'Runs only in the desktop app'
      }
      if (!isLocal) {
        return 'Added on another computer'
      }
      return provider.family
        ? `${provider.family} models, on this computer`
        : 'Answers Auto, on this computer'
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

export const getProviderDescription = (
  provider: AiProvider,
  isLocal: boolean
) =>
  (provider.enabled && getStatusText(provider)) || getDetails(provider, isLocal)
