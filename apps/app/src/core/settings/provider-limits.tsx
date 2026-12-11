import { Button } from '@tamery/ui/components/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@tamery/ui/components/popover'
import { Skeleton } from '@tamery/ui/components/skeleton'
import { cn } from '@tamery/ui/utils/cn'

import { ContextRing } from '~/modules/chat/conversation/context-ring'

import { LimitMeter } from './limit-meter'
import { isLimitReached } from './provider-limit'
import type { ProviderLimitsState } from './use-provider-limits'

// WARN(engine): One width while loading and after, or the text beside it wraps anew and the row jumps.
const SLOT_CLASS = 'flex h-6 min-w-16 items-center justify-end md:min-w-32'

export const ProviderLimits = ({
  name,
  state: { isFetching, limits },
}: {
  name: string
  state: ProviderLimitsState
}) => {
  if (!limits) {
    return (
      <div className={SLOT_CLASS}>
        {isFetching ? (
          <Skeleton className="mr-2.5 h-3 w-12" />
        ) : (
          <span className="text-muted-foreground px-2.5 text-xs">
            Limits unknown
          </span>
        )}
      </div>
    )
  }
  const [shown] = limits
  if (!shown) {
    return null
  }
  const summary =
    shown.used === null ? shown.text : `${Math.floor(shown.used)}%`
  const isReached = isLimitReached(shown)

  return (
    <div className={SLOT_CLASS}>
      <Popover>
        <PopoverTrigger
          openOnHover
          delay={300}
          render={
            <Button
              variant="ghost-muted"
              size="xs"
              aria-label={`${name}, ${shown.label}: ${shown.text}`}
            />
          }
        >
          <span
            data-mask
            className={cn(
              'flex items-center gap-1.5 tabular-nums',
              isReached && 'text-destructive',
              isFetching && 'animate-pulse'
            )}
          >
            {shown.used !== null && (
              <ContextRing
                isReached={isReached}
                share={Math.min(shown.used / 100, 1)}
              />
            )}
            {summary}
          </span>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="end"
          className="w-64"
          aria-label={`${name} limits`}
        >
          {limits.map((limit) => (
            <LimitMeter key={limit.label} limit={limit} />
          ))}
        </PopoverContent>
      </Popover>
    </div>
  )
}
