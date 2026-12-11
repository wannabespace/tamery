import type { AppMessageMetadata } from '@tamery/ai/message'
import { Button } from '@tamery/ui/components/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@tamery/ui/components/popover'

import { formatDuration } from '~/utils/duration'

import { InfoRow } from '../info-row'
import { getAnswerFacts } from './answer-facts'

export const AnswerDetails = ({
  metadata,
}: {
  metadata: AppMessageMetadata
}) => {
  const { finishedAt, model, modelName, provider, startedAt } = metadata
  const name = modelName ?? model
  const took =
    startedAt && finishedAt ? formatDuration(finishedAt - startedAt) : null
  const facts = getAnswerFacts(metadata)
  if (!(name || provider || took)) {
    return null
  }
  const label = (
    <>
      <span className="truncate">
        {name}
        {name && provider && ' · '}
        {provider && <span data-mask>{provider.name}</span>}
      </span>
      {took && (
        <span className="shrink-0">
          {(name || provider) && '· '}
          {took}
        </span>
      )}
    </>
  )

  return facts.length === 0 ? (
    <span className="text-muted-foreground ml-1.5 flex min-w-0 gap-1 text-xs">
      {label}
    </span>
  ) : (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={300}
        render={
          <Button
            variant="ghost-muted"
            size="xs"
            className="min-w-0 shrink justify-start"
          />
        }
      >
        {label}
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-64">
        <div className="flex flex-col gap-1">
          {facts.map((fact) => (
            <InfoRow key={fact.label} label={fact.label}>
              <span data-mask className="truncate tabular-nums">
                {fact.value}
              </span>
            </InfoRow>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
