import { useParams } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { useSubscription } from 'seitu/react'

import { panelSize } from '~/core/shell/panels'
import { navigatorPanel } from '~/modules/navigator/panel'
import { queryLoggerPanel } from '~/modules/query-logger/panel'
import { resourcePanelClassName } from '~/shell'

export const ConnectionSkeleton = () => {
  const { resourceId } = useParams({
    from: '/_protected/connection/$resourceId',
  })
  const navigatorOpen = useSubscription(navigatorPanel.open(resourceId))
  const navigatorSize = useSubscription(panelSize(navigatorPanel))
  const loggerOpen = useSubscription(queryLoggerPanel.open(resourceId))
  const loggerSize = useSubscription(panelSize(queryLoggerPanel))

  return (
    <div aria-hidden className="flex min-h-0 flex-1 p-2">
      {navigatorOpen && (
        <div
          className="h-full w-(--size) shrink-0 max-md:hidden"
          style={{ '--size': `${navigatorSize}px` } as CSSProperties}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={resourcePanelClassName}>
          <div className="bg-body/50 h-8 shrink-0 border-b" />
        </div>
        {loggerOpen && (
          <div
            className="flex h-(--size) shrink-0 flex-col pt-1.5"
            style={{ '--size': `${loggerSize}px` } as CSSProperties}
          >
            <div className={resourcePanelClassName} />
          </div>
        )}
      </div>
    </div>
  )
}
