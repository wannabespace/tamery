import { AiNetworkIcon, ApiIcon, Coins01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AI_KEY_PROVIDERS, isAiKeyProvider } from '@tamery/shared/ai-provider'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'

import type { AiProvider } from '~/core/user/ai-providers'

const GLYPHS = { agent: AiNetworkIcon, endpoint: ApiIcon, tamery: Coins01Icon }

export const ProviderIcon = ({
  className = 'size-5',
  provider,
}: {
  className?: string
  provider: AiProvider
}) => {
  if (isAiKeyProvider(provider.kind)) {
    return (
      <AiProviderIcon
        provider={AI_KEY_PROVIDERS[provider.kind]}
        className={className}
      />
    )
  }
  return provider.family ? (
    <AiProviderIcon provider={provider.family} className={className} />
  ) : (
    <HugeiconsIcon
      icon={GLYPHS[provider.kind]}
      strokeWidth={2}
      className={className}
    />
  )
}
