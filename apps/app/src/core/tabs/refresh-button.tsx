import { RefreshButton } from '@tamery/ui/components/custom/refresh-button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { useEffect, useEffectEvent, useState } from 'react'

import { globalHooks } from '~/core/global-hooks'
import { ShortcutKbd } from '~/core/keyboard/shortcut-kbd'

export const TabRefreshButton = ({
  isFetching,
  label,
  refresh,
}: {
  isFetching: boolean
  label: string
  refresh: () => Promise<unknown>
}) => {
  const [isRefreshing, setIsRefreshing] = useState(false)
  const handleRefresh = async () => {
    if (isFetching) {
      return
    }
    setIsRefreshing(true)
    await refresh().finally(() => setIsRefreshing(false))
  }
  const onRefreshPressed = useEffectEvent(handleRefresh)

  useEffect(() => globalHooks.hook('refreshPressed', onRefreshPressed), [])

  return (
    <Tooltip shortcut={<ShortcutKbd shortcut="refresh" />}>
      <TooltipTrigger
        render={
          <RefreshButton
            variant="ghost-muted"
            size="icon-xs"
            aria-label="Refresh"
            iconClassName="size-3.5"
            refreshing={isRefreshing}
            onClick={handleRefresh}
          />
        }
      />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}
