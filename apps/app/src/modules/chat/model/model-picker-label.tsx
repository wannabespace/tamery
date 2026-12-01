import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'

export const ModelPickerLabel = ({
  isUnavailable,
  model,
}: {
  isUnavailable: boolean
  model: { agent: string | null; name: string; provider: string } | undefined
}) => (
  <>
    {model && <AiProviderIcon provider={model.provider} />}
    <span className="text-foreground truncate">
      {isUnavailable ? 'Model unavailable' : (model?.name ?? 'Auto model')}
    </span>
    {!isUnavailable && model?.agent && (
      <span className="text-muted-foreground truncate" data-mask>
        {model.agent}
      </span>
    )}
  </>
)
