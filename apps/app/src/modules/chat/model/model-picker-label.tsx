import { AiNetworkIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'

export const ModelPickerLabel = ({
  agent,
  isUnavailable,
  model,
}: {
  agent: { name: string } | null
  isUnavailable: boolean
  model: { name: string; provider: string } | undefined
}) => {
  if (agent) {
    return (
      <>
        <HugeiconsIcon icon={AiNetworkIcon} strokeWidth={2} />
        <span data-mask className="text-foreground truncate">
          {agent.name}
        </span>
      </>
    )
  }
  return (
    <>
      {model && <AiProviderIcon provider={model.provider} />}
      <span className="text-foreground truncate">
        {isUnavailable ? 'Model unavailable' : (model?.name ?? 'Auto model')}
      </span>
    </>
  )
}
