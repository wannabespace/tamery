import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'

import { getProviderName } from '~/core/settings/ai-provider-description'
import type { AiProvider } from '~/core/user/ai-providers'

export const ModelPickerLabel = ({
  isPinned,
  isUnavailable,
  model,
  via,
}: {
  isPinned: boolean
  isUnavailable: boolean
  model: { name: string; provider: string } | undefined
  via: AiProvider | undefined
}) => (
  <>
    {model && <AiProviderIcon provider={model.provider} />}
    <span className="text-foreground truncate">
      {isUnavailable ? 'Model unavailable' : (model?.name ?? 'Auto model')}
    </span>
    {!isUnavailable && via && (
      <span className="text-muted-foreground truncate" data-mask>
        {isPinned ? 'only via' : 'via'} {getProviderName(via)}
      </span>
    )}
  </>
)
