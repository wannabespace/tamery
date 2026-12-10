import type { AppMessageMetadata, AppUIMessage } from '@tamery/ai/message'
import { failureReason } from '@tamery/ai/message'

export type SwitchText = (string | { name: string })[]

export const getProviderSwitches = (messages: AppUIMessage[]) => {
  const switches = new Map<string, SwitchText>()
  let previous: AppMessageMetadata['provider']
  for (const { id, metadata, role } of messages) {
    const provider = metadata?.provider
    if (role !== 'assistant' || !provider) {
      continue
    }
    const failed = (metadata.failedProviders ?? []).filter(
      (entry) => entry.id !== provider.id
    )
    if (failed.length > 0) {
      switches.set(id, [
        'Switched to ',
        { name: provider.name },
        ': ',
        ...failed.flatMap((entry, index) => [
          ...(index > 0 ? [', '] : []),
          { name: entry.name },
          ` ${failureReason(entry)}`,
        ]),
      ])
    } else if (previous && previous.name !== provider.name) {
      switches.set(id, [
        'Switched to ',
        { name: provider.name },
        ' from ',
        { name: previous.name },
      ])
    }
    previous = provider
  }
  return switches
}
