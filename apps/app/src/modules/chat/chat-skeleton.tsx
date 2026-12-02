import { COMPOSER_RADIUS } from '@tamery/ui/components/input-group.utils'
import { Skeleton } from '@tamery/ui/components/skeleton'
import { cn } from '@tamery/ui/lib/utils'

import { CHAT_COLUMN } from './chat-column'
import { CHAT_COMPOSER_FORM } from './composer-stand-in'

const skeletonTurns = [
  { bubble: 'w-40', lines: ['w-full', 'w-11/12', 'w-3/5'] },
  { bubble: 'w-28', lines: ['w-10/12', 'w-full', 'w-2/3'] },
]

export const ChatSkeleton = () => (
  <>
    <div
      className={cn(
        CHAT_COLUMN,
        'flex min-h-0 flex-1 flex-col gap-13 overflow-hidden p-3'
      )}
    >
      {skeletonTurns.map(({ bubble, lines }) => (
        <div key={bubble} className="flex flex-col gap-4">
          <div className={cn('self-end', bubble)}>
            <Skeleton className="h-9 rounded-3xl" />
          </div>
          <div className="flex flex-col gap-2">
            {lines.map((line) => (
              <div key={line} className={line}>
                <Skeleton className="h-2.5 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
    <div className={cn(CHAT_COLUMN, CHAT_COMPOSER_FORM)}>
      <div className={cn(COMPOSER_RADIUS, 'overflow-hidden')}>
        <Skeleton className="h-24" />
      </div>
    </div>
  </>
)
