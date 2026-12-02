import { AiNetworkIcon, ApiIcon, Coins01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AI_KEY_PROVIDERS } from '@tamery/shared/ai-provider'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'

import type { AiProvider } from '~/core/user/ai-providers'

export const ProviderIcon = ({
  className = 'size-5',
  provider,
}: {
  className?: string
  provider: AiProvider
}) => {
  if (provider.kind === 'agent' && provider.family) {
    return <AiProviderIcon provider={provider.family} className={className} />
  }
  if (provider.kind === 'agent' || provider.kind === 'endpoint') {
    return (
      <HugeiconsIcon
        icon={provider.kind === 'agent' ? AiNetworkIcon : ApiIcon}
        strokeWidth={2}
        className={className}
      />
    )
  }
  if (provider.kind === 'tamery') {
    return (
      <HugeiconsIcon icon={Coins01Icon} strokeWidth={2} className={className} />
    )
  }
  return (
    <AiProviderIcon
      provider={AI_KEY_PROVIDERS[provider.kind]}
      className={className}
    />
  )
}
