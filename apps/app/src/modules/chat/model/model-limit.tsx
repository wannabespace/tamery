import { getProviderName } from '~/core/settings/ai-provider-description'

import type { getModelLimit } from './limited-models'

export const ModelLimit = ({
  limit,
}: {
  limit: ReturnType<typeof getModelLimit>
}) =>
  limit && (
    <span className="text-muted-foreground truncate text-xs">
      {limit.answeredBy ? (
        <>
          on <span data-mask>{getProviderName(limit.answeredBy)}</span>
        </>
      ) : (
        'At its limit'
      )}
    </span>
  )
