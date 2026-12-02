import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@tamery/ui/components/select'

import {
  getProviderName,
  getStatusLabel,
} from '~/core/settings/ai-provider-description'
import { ProviderIcon } from '~/core/settings/ai-provider-icon'
import type { AiProvider } from '~/core/user/ai-providers'

const AUTOMATIC = 'automatic'

export const ProviderSelect = ({
  automatic,
  choices,
  pinned,
  onPin,
}: {
  automatic: AiProvider | undefined
  choices: AiProvider[]
  pinned: AiProvider | undefined
  onPin: (provider: AiProvider | null) => void
}) => {
  const automaticLabel = (
    <>
      Automatic
      {automatic && (
        <span className="text-muted-foreground truncate" data-mask>
          {getProviderName(automatic)}
        </span>
      )}
    </>
  )
  return (
    <Select
      value={pinned?.id ?? AUTOMATIC}
      onValueChange={(id) =>
        onPin(choices.find((provider) => provider.id === id) ?? null)
      }
    >
      <SelectTrigger size="xs" variant="ghost-faint" aria-label="Provider">
        <SelectValue>
          {pinned ? (
            <span className="truncate" data-mask>
              {getProviderName(pinned)}
            </span>
          ) : (
            automaticLabel
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent size="xs" align="end" alignItemWithTrigger={false}>
        <SelectItem value={AUTOMATIC}>{automaticLabel}</SelectItem>
        <SelectSeparator />
        {choices.map((provider) => (
          <SelectItem key={provider.id} value={provider.id}>
            <ProviderIcon provider={provider} className="size-3" />
            <span className="truncate" data-mask>
              {getProviderName(provider)}
            </span>
            {getStatusLabel(provider) && (
              <span className="text-muted-foreground shrink-0">
                {getStatusLabel(provider)}
              </span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
