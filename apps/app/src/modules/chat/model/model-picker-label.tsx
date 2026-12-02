import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'

import { getProviderName } from '~/core/settings/ai-provider-description'
import type { AiProvider } from '~/core/user/ai-providers'

export const ModelPickerLabel = ({
  isUnavailable,
  model,
  pinned,
}: {
  isUnavailable: boolean
  model: { name: string; provider: string } | undefined
  pinned: AiProvider | undefined
}) => (
  <>
    {model && <AiProviderIcon provider={model.provider} />}
    <span className="text-foreground truncate">
      {isUnavailable ? 'Model unavailable' : (model?.name ?? 'Auto model')}
    </span>
    {pinned && (
      <span className="text-muted-foreground truncate" data-mask>
        only via {getProviderName(pinned)}
      </span>
    )}
  </>
)
