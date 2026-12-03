import { Button } from '@tamery/ui/components/button'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'

import { checkOrUpgrade, usePermissions } from '~/core/user/permissions'
import { isCompletionLimitReached, usageQueryOptions } from '~/core/user/usage'

export const CompletionLimitNote = () => {
  const unlimited = usePermissions().check('ai.query.completeUnlimited')
  const { data: usage } = useQuery({
    ...usageQueryOptions,
    enabled: !unlimited,
    throwOnError: false,
  })

  if (!usage?.complete || !isCompletionLimitReached(usage)) {
    return null
  }

  return (
    <div className="bg-input text-muted-foreground absolute right-4 bottom-2 flex items-center gap-1.5 rounded-md pl-2 text-xs">
      Free AI completions are used up until{' '}
      {format(usage.complete.resetAt, 'EEEE')}.
      <Button
        size="xs"
        variant="link"
        onClick={() => checkOrUpgrade('ai.query.completeUnlimited')}
      >
        Upgrade to Pro
      </Button>
    </div>
  )
}
