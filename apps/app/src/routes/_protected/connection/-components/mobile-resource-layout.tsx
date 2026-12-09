import { cn } from '@tamery/ui/utils/cn'
import { Outlet, useRouter } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { useEffect } from 'react'
import { useSubscription } from 'seitu/react'

import { panelSize } from '~/core/shell/panels'
import { Navigator } from '~/modules/navigator/navigator'
import { navigatorPanel } from '~/modules/navigator/panel'
import { queryLoggerPanel } from '~/modules/query-logger/panel'
import { TabBar } from '~/modules/tab-bar/tab-bar'
import { resourcePanelClassName } from '~/shell'

export const MobileResourceLayout = ({
  resourceId,
}: {
  resourceId: string
}) => {
  const router = useRouter()
  const navigatorOpenValue = navigatorPanel.open(resourceId)
  const navigatorOpen = useSubscription(navigatorOpenValue)
  const loggerOpen = useSubscription(queryLoggerPanel.open(resourceId))
  const loggerSize = useSubscription(panelSize(queryLoggerPanel))

  useEffect(() => {
    const showNavigatorWithoutTab = () =>
      navigatorOpenValue.set(
        !router.state.matches.some(
          ({ routeId }) =>
            routeId === '/_protected/connection/$resourceId/$tabId'
        )
      )
    showNavigatorWithoutTab()
    return router.subscribe('onResolved', showNavigatorWithoutTab)
  }, [navigatorOpenValue, router])

  return (
    <div className="flex min-h-0 flex-1 flex-col p-2">
      <div className={resourcePanelClassName}>
        <TabBar />
        {navigatorOpen && (
          <div className="flex min-h-0 flex-1 flex-col pt-1.5 pl-1.5">
            <Navigator />
          </div>
        )}
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col',
            navigatorOpen && 'hidden'
          )}
        >
          <Outlet />
        </div>
      </div>
      {loggerOpen && (
        <div
          className="h-(--size) shrink-0"
          style={{ '--size': `${loggerSize}px` } as CSSProperties}
        >
          <queryLoggerPanel.Component />
        </div>
      )}
    </div>
  )
}
