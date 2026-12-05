import {
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  makerName,
  TAMERY_CREDITS,
} from '@tamery/shared/ai/provider'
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
      return makerName(AI_KEY_PROVIDERS[provider.kind])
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
        ? 'Refused the request. Check the address and model, or Replace key to enter them again.'
        : 'The key stopped working. Replace it to use this provider again.'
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

const getDetails = (provider: AiProvider, isLocal: boolean) => {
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
      if (!window.electron) {
        return 'Runs only in the desktop app'
      }
      if (!isLocal) {
        return 'Added on another computer'
      }
      return provider.family
        ? `${makerName(provider.family)} models, on this computer`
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
            : `, ${makerName(AI_KEY_PROVIDERS[provider.kind])} models`}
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
