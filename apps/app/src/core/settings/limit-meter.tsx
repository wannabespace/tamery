import { Progress } from '@tamery/ui/components/progress'

import { formatResetTime } from '~/utils/reset-time'

import type { ProviderLimit } from './provider-limit'
import { isLimitReached } from './provider-limit'

export const LimitMeter = ({ limit }: { limit: ProviderLimit }) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between gap-3">
      <span className="font-medium">{limit.label}</span>
      <span
        data-mask
        className="text-muted-foreground shrink-0 text-xs tabular-nums"
      >
        {limit.text}
      </span>
    </div>
    {limit.used !== null && (
      <Progress
        aria-label={limit.label}
        value={Math.min(limit.used, 100)}
        variant={isLimitReached(limit) ? 'destructive' : 'default'}
      />
    )}
    {limit.resetsAt !== null && (
      <span className="text-muted-foreground text-xs">
        Resets <span data-mask>{formatResetTime(limit.resetsAt)}</span>
      </span>
    )}
  </div>
)
