import type {
  AppMessageMetadata,
  AppUIMessage,
  FailedProvider,
} from '@tamery/ai/message'

const failure = ({ kind, status }: FailedProvider) => {
  switch (status) {
    case 'invalid': {
      return kind === 'agent' ? 'isn’t signed in' : 'key stopped working'
    }
    case 'limited': {
      return 'hit its limit'
    }
    case 'unavailable': {
      return 'didn’t answer'
    }
    default: {
      return 'couldn’t answer'
    }
  }
}

export const getProviderSwitches = (messages: AppUIMessage[]) => {
  const switches = new Map<string, string>()
  let previous: AppMessageMetadata['provider']
  for (const { id, metadata, role } of messages) {
    const provider = metadata?.provider
    if (role !== 'assistant' || !provider) {
      continue
    }
    const failed = metadata.failedProviders ?? []
    if (failed.length > 0) {
      switches.set(
        id,
        `Switched to ${provider.name}: ${failed
          .map((entry) => `${entry.name} ${failure(entry)}`)
          .join(', ')}`
      )
    } else if (previous && previous.id !== provider.id) {
      switches.set(id, `Switched to ${provider.name} from ${previous.name}`)
    }
    previous = provider
  }
  return switches
}
