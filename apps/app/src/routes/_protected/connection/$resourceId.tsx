import { UnavailableIcon } from '@hugeicons/core-free-icons'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { title } from '@tamery/shared/format/title'
import { Button } from '@tamery/ui/components/button'
import { IconEmpty } from '@tamery/ui/components/custom/icon-empty'
import {
  ResizableGroup,
  ResizableSeparator,
  ResizablePanel,
} from '@tamery/ui/components/custom/resizable'
import { cn } from '@tamery/ui/utils/cn'
import { eq, useLiveQuery } from '@tanstack/react-db'
import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  useRouter,
} from '@tanstack/react-router'
import { useEffect } from 'react'
import { useSubscription } from 'seitu/react'
import { toast } from 'sonner'

import { ROUTE_PENDING_MS } from '~/components/route-pending'
import { getDefaultSchema } from '~/core/catalog/capabilities'
import {
  prefetchConnectionResourceCore,
  useFetchingConfig,
} from '~/core/connection/fetching'
import { FetchingReason } from '~/core/connection/fetching-reason'
import {
  lastOpenedResourcesStorageValue,
  MAX_REMEMBERED_RESOURCES,
} from '~/core/connection/last-opened-resources'
import { useConnectionContext } from '~/core/connection/route'
import { useShortcut, useShortcuts } from '~/core/keyboard/use-shortcuts'
import { useMachineRoute } from '~/core/runtime/machine/pairing'
import { mobileLayoutQuery } from '~/core/shell/media'
import type { Panel } from '~/core/shell/panels'
import { panelSize, useShellLayout } from '~/core/shell/panels'
import { workspaceSelection } from '~/core/workspace/utils'
import { useGoBack } from '~/hooks/use-go-back'
import { MachineNotPaired } from '~/modules/machine/machine-not-paired'
import { useEscapeToNavigator } from '~/modules/navigator/keyboard'
import { Navigator } from '~/modules/navigator/navigator'
import { showNavigatorSection } from '~/modules/navigator/navigator-header'
import { navigatorPanel } from '~/modules/navigator/panel'
import type { NavigatorMode } from '~/modules/navigator/stores'
import { navigatorOpenValue, toggleNavigator } from '~/modules/navigator/stores'
import { toggleLogger } from '~/modules/query-logger/logger-open'
import { queryLoggerPanel } from '~/modules/query-logger/panel'
import { TabBar } from '~/modules/tab-bar/tab-bar'
import { resourcePanelClassName } from '~/shell'

import { ConnectionError } from './-components/connection-error'
import { ConnectionSkeleton } from './-components/connection-skeleton'
import { UnlockForm } from './-components/unlock-form'

const REGION_MOTION = {
  bottom: {
    animate: { translateY: '0' },
    initial: { translateY: '100%' },
  },
  left: {
    animate: { scale: 1 },
    className: 'origin-left',
    initial: { scale: 0.85 },
  },
}

const RegionPanel = ({
  panel,
  resourceId,
}: {
  panel: Panel
  resourceId: string
}) => {
  const openValue = panel.open(resourceId)
  const sizeValue = panelSize(panel)
  const opened = useSubscription(openValue)
  const size = useSubscription(sizeValue)
  const { Component } = panel
  const separator = (
    <ResizableSeparator key="separator" aria-label={`Resize ${panel.label}`} />
  )
  const content = (
    <ResizablePanel
      key="panel"
      size={size}
      onSizeChange={(next) => sizeValue.set(next)}
      defaultSize={panel.defaultSize}
      minSize={panel.minSize}
      maxSize={panel.maxSize}
      collapsed={!opened}
      onCollapsedChange={(collapsed) => openValue.set(!collapsed)}
      {...REGION_MOTION[panel.region]}
    >
      <Component />
    </ResizablePanel>
  )

  return panel.region === 'left' ? [content, separator] : [separator, content]
}

const ResourcePage = () => {
  const { collections, connection, connectionResource } = useConnectionContext()
  const goBack = useGoBack()
  const navigate = useNavigate()
  const { data: liveConnection, isReady } = useLiveQuery({
    query: (q) =>
      q
        .from({ c: collections.connectionsCollection })
        .where(({ c }) => eq(c.id, connection.id))
        .findOne(),
  })
  const isRemoved = isReady && !liveConnection

  useEffect(() => {
    if (isRemoved) {
      toast.info('This connection is no longer available')
      void navigate({ to: '/' })
    }
  }, [isRemoved, navigate])

  useShellLayout(connectionResource.id)

  useEffect(() => {
    const last = lastOpenedResourcesStorageValue.get()
    if (last[0] !== connectionResource.id) {
      lastOpenedResourcesStorageValue.set(
        [
          connectionResource.id,
          ...last.filter((resourceId) => resourceId !== connectionResource.id),
        ].slice(0, MAX_REMEMBERED_RESOURCES)
      )
    }
  }, [connectionResource.id])

  const fetching = useFetchingConfig(connection)
  const machineRoute = useMachineRoute(connection.id)
  const needsDetails = fetching.type === 'waiting-for-details'
  const locked = fetching.type === 'waiting-for-password' || needsDetails
  const isMobile = useSubscription(mobileLayoutQuery)
  const navigatorOpen = useSubscription(navigatorOpenValue)
  const showsNavigatorOnly = isMobile && navigatorOpen
  const router = useRouter()

  useEffect(() => {
    if (!isMobile) {
      return
    }
    const showNavigatorWithoutTab = () =>
      navigatorOpenValue.set(
        !router.state.matches.some(
          ({ routeId }) =>
            routeId === '/_protected/connection/$resourceId/$tabId'
        )
      )
    showNavigatorWithoutTab()
    return router.subscribe('onResolved', showNavigatorWithoutTab)
  }, [isMobile, router])

  useShortcut('toggleNavigator', toggleNavigator, { enabled: !locked })
  useShortcut('queryLogger', () => toggleLogger(connectionResource.id), {
    enabled: !locked,
  })
  const showSection = (section: NavigatorMode) => () =>
    showNavigatorSection(connectionResource.id, section)
  useShortcuts(
    [
      { callback: showSection('tables'), shortcut: 'navigatorTables' },
      { callback: showSection('definitions'), shortcut: 'navigatorSchema' },
      { callback: showSection('chats'), shortcut: 'navigatorChats' },
    ],
    { enabled: !locked }
  )
  useEscapeToNavigator(!locked)

  // WARN(engine): Route context keeps the row from entry, so a refetch under a removed connection would throw to the error page.
  if (isRemoved) {
    return null
  }

  if (machineRoute && !machineRoute.pairing) {
    return (
      <MachineNotPaired connectionId={connection.id} route={machineRoute} />
    )
  }

  if (locked) {
    return <UnlockForm scope={needsDetails ? 'details' : 'credentials'} />
  }

  if (!fetching.canSend && fetching.reason) {
    return (
      <div className="flex h-screen min-h-[inherit] flex-col">
        <IconEmpty
          icon={UnavailableIcon}
          title="Can't open this connection here"
          description={<FetchingReason reason={fetching.reason} />}
        >
          <Button variant="outline" onClick={goBack}>
            Back
          </Button>
        </IconEmpty>
      </div>
    )
  }

  return (
    <ResizableGroup orientation="horizontal" className="p-2">
      {!isMobile && (
        <RegionPanel
          panel={navigatorPanel}
          resourceId={connectionResource.id}
        />
      )}
      <ResizablePanel className="flex flex-col">
        <ResizableGroup orientation="vertical">
          <ResizablePanel className="flex flex-col">
            <div className={resourcePanelClassName}>
              <TabBar />
              {showsNavigatorOnly && (
                <div className="flex min-h-0 flex-1 flex-col pt-1.5 pl-1.5">
                  <Navigator />
                </div>
              )}
              <div className={cn('contents', showsNavigatorOnly && 'hidden')}>
                <Outlet />
              </div>
            </div>
          </ResizablePanel>
          <RegionPanel
            panel={queryLoggerPanel}
            resourceId={connectionResource.id}
          />
        </ResizableGroup>
      </ResizablePanel>
    </ResizableGroup>
  )
}

export const Route = createFileRoute('/_protected/connection/$resourceId')({
  component: ResourcePage,
  errorComponent: ConnectionError,
  pendingComponent: ConnectionSkeleton,
  pendingMs: ROUTE_PENDING_MS,
  beforeLoad: async ({ context, params }) => {
    const {
      connectionsCollection,
      connectionsResourcesCollection,
      connectionStringsCollection,
      workspacesCollection,
    } = context.collections

    let connectionResource = connectionsResourcesCollection.get(
      params.resourceId
    )
    let connection = connectionResource
      ? connectionsCollection.get(connectionResource.connectionId)
      : undefined

    if (!(connectionResource && connection)) {
      await Promise.all([
        connectionsResourcesCollection.utils.whenSynced(),
        connectionsCollection.utils.whenSynced(),
      ])

      connectionResource = connectionsResourcesCollection.get(params.resourceId)
      connection = connectionResource
        ? connectionsCollection.get(connectionResource.connectionId)
        : undefined
    }

    if (!(connectionResource && connection)) {
      lastOpenedResourcesStorageValue.set((prev) =>
        prev.filter((id) => id !== params.resourceId)
      )
      throw redirect({ to: '/' })
    }

    const activeWorkspace = workspaceSelection.current(
      workspacesCollection.toArray
    )

    if (activeWorkspace && connection.workspaceId !== activeWorkspace.id) {
      throw redirect({ to: '/' })
    }

    const dialect = getDialect(connection.type)

    return {
      connection,
      connectionResource,
      defaultSchema: getDefaultSchema(dialect, {
        loginSchema:
          connectionStringsCollection.get(connection.id)?.defaultSchema ?? null,
        resourceName: connectionResource.name,
      }),
      dialect,
    }
  },
  loader: async ({ context }) => {
    prefetchConnectionResourceCore(context.connectionResource)
    await context.collections.chatsCollection.preload()

    return {
      connection: context.connection,
      connectionResource: context.connectionResource,
    }
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          {
            title: title(
              loaderData.connection.name,
              loaderData.connectionResource.name
            ),
          },
        ]
      : [],
  }),
})
