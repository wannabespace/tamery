import type { AppMessageMetadata, AppUIMessage } from '@tamery/ai/message'
import type { AiProviderStatus } from '@tamery/shared/ai-provider'

const FAILURES: Record<AiProviderStatus, string> = {
  invalid: 'key stopped working',
  limited: 'hit its limit',
  unavailable: 'didn’t answer',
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
          .map(
            ({ name, status }) =>
              `${name} ${status ? FAILURES[status] : 'couldn’t answer'}`
          )
          .join(', ')}`
      )
    } else if (previous && previous.id !== provider.id) {
      switches.set(id, `Switched to ${provider.name} from ${previous.name}`)
    }
    previous = provider
  }
  return switches
}
