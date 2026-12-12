import {
  ArrowRight01Icon,
  Delete02Icon,
  PlusSignIcon,
  Tick02Icon,
  UnfoldMoreIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AppLogo } from '@tamery/ui/components/brand/app-logo'
import { Button } from '@tamery/ui/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@tamery/ui/components/dropdown-menu'
import { ConnectionIcon } from '@tamery/ui/components/icons/connection-icon'
import { cn } from '@tamery/ui/utils/cn'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useNavigate, useParams } from '@tanstack/react-router'
import type { CSSProperties, ComponentRef, ReactNode } from 'react'
import { useRef, useState } from 'react'
import { useSubscription } from 'seitu/react'

import { Link } from '~/components/link'
import { TitleBar } from '~/components/title-bar'
import { queryClient } from '~/core/api/query-client'
import { useCollections } from '~/core/collections'
import { ConnectionResourceLink } from '~/core/connection/connection-resource-link'
import { lastOpenedResourcesStorageValue } from '~/core/connection/last-opened-resources'
import { ResourceLabel } from '~/core/connection/resource-label'
import type { Connection, ConnectionResource } from '~/core/connection/sync'
import { useConnectionResourceLinkParams } from '~/core/connection/use-connection-resource-link-params'
import { connectionResourcesQueryOptions } from '~/core/queries/connection/resources'
import { AgentHostingIndicator } from '~/core/settings/agent-hosting'
import { useActiveWorkspace } from '~/core/workspace/hooks'
import { isViewOnly } from '~/core/workspace/utils'
import { CommandPaletteButton } from '~/modules/actions-center/command-palette-button'
import { RunsOn } from '~/modules/machine/runs-on'
import { OpenInWeb } from '~/modules/open-in-web/open-in-web'
import { UpdateButton, VersionButton } from '~/modules/updates/update-button'
import { UserButton } from '~/modules/user-menu/user-button'

import { RemoveConnectionDialog } from './remove-connection-dialog'
import { WorkspaceSwitcher } from './workspace-switcher'

interface ConnectionGroup {
  connection: Connection
  resources: ConnectionResource[]
}

const CurrentTick = ({ className }: { className?: string }) => (
  <HugeiconsIcon
    icon={Tick02Icon}
    strokeWidth={2}
    aria-label="Current"
    className={cn('text-muted-foreground size-3.5 shrink-0', className)}
  />
)

const ConnectionSubMenu = ({
  group: { connection, resources },
  lastResource,
  currentResourceId,
  onRemove,
  onNavigate,
  viewOnly,
}: {
  group: ConnectionGroup
  lastResource: ConnectionResource
  currentResourceId: string | undefined
  onRemove: (connection: Connection) => void
  onNavigate: () => void
  viewOnly: boolean
}) => {
  const navigate = useNavigate()
  const lastResourceLink = useConnectionResourceLinkParams(lastResource.id)

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger
        onClick={() => {
          onNavigate()
          navigate(lastResourceLink)
        }}
      >
        <ConnectionIcon
          type={connection.type}
          provider={connection.provider}
          className="size-4 shrink-0"
        />
        <span data-mask className="truncate">
          {connection.name}
        </span>
        {connection.label && (
          <span data-mask className="text-muted-foreground shrink-0">
            {connection.label}
          </span>
        )}
        {connection.color && (
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full bg-(--color)"
            style={{ '--color': connection.color } as CSSProperties}
          />
        )}
        {resources.some((resource) => resource.id === currentResourceId) && (
          <CurrentTick className="-ml-0.5" />
        )}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-h-[60vh] min-w-48 overflow-auto">
        {resources.map((resource) => (
          <DropdownMenuItem
            key={resource.id}
            render={
              <ConnectionResourceLink
                resourceId={resource.id}
                activateOn="click"
              />
            }
          >
            <span data-mask className="truncate">
              <ResourceLabel connection={connection} name={resource.name} />
            </span>
            {resource.id === currentResourceId && (
              <CurrentTick className="ml-auto" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={viewOnly}
          onClick={() => onRemove(connection)}
        >
          <HugeiconsIcon
            icon={Delete02Icon}
            strokeWidth={2}
            className="size-4"
          />
          Remove
          {viewOnly && (
            <span className="text-muted-foreground ml-auto text-xs">
              View only
            </span>
          )}
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

const ConnectionsDropdown = ({
  groups,
  current,
  currentResourceId,
  onRemove,
  children,
}: {
  groups: ConnectionGroup[]
  current: Connection | undefined
  currentResourceId: string | undefined
  onRemove: (connection: Connection) => void
  children: ReactNode
}) => {
  const [open, setOpen] = useState(false)
  const { connectionStringsCollection } = useCollections()
  const lastOpenedResources = useSubscription(lastOpenedResourcesStorageValue)
  const viewOnly = isViewOnly(useActiveWorkspace().data)

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            // oxlint-disable-next-line shadcn/no-restyle -- title-bar pickers sit tighter than a toolbar button
            className="max-w-64 min-w-0 shrink gap-1.5 px-2 max-md:px-1"
          />
        }
      >
        {current ? (
          <>
            <ConnectionIcon
              type={current.type}
              provider={current.provider}
              className="size-4 shrink-0"
            />
            <span data-mask className="min-w-8 truncate">
              {current.name}
            </span>
            {current.color && (
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full bg-(--color)"
                style={{ '--color': current.color } as CSSProperties}
              />
            )}
          </>
        ) : (
          <span className="truncate">Connections</span>
        )}
        <HugeiconsIcon
          icon={UnfoldMoreIcon}
          strokeWidth={2}
          className="text-muted-foreground/70 size-3 shrink-0 max-md:hidden"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-[70vh] min-w-64 overflow-auto"
      >
        {children}
        {groups.length === 0 && (
          <div className="text-muted-foreground px-2 py-1.5 text-sm">
            No connections yet
          </div>
        )}
        {groups.map((group) => {
          const lastOpenedId = lastOpenedResources.find((id) =>
            group.resources.some((resource) => resource.id === id)
          )
          const defaultResourceName = connectionStringsCollection.get(
            group.connection.id
          )?.defaultResourceName
          const lastResource =
            group.resources.find((resource) => resource.id === lastOpenedId) ??
            group.resources.find(
              (resource) => resource.name === defaultResourceName
            ) ??
            group.resources[0]
          if (!lastResource) {
            return null
          }
          return (
            <ConnectionSubMenu
              key={group.connection.id}
              group={group}
              lastResource={lastResource}
              currentResourceId={currentResourceId}
              onRemove={onRemove}
              onNavigate={() => setOpen(false)}
              viewOnly={viewOnly}
            />
          )
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={viewOnly}
          render={<Link to="/create" activateOn="click" disabled={viewOnly} />}
        >
          <HugeiconsIcon
            icon={PlusSignIcon}
            strokeWidth={2}
            className="size-4 shrink-0"
          />
          Add new connection
          {viewOnly && (
            <span className="text-muted-foreground ml-auto text-xs">
              View only
            </span>
          )}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const ResourcesDropdown = ({
  connection,
  current,
  children,
}: {
  connection: Connection
  current: ConnectionResource
  children: ReactNode
}) => (
  <DropdownMenu
    onOpenChange={(open) => {
      if (open) {
        void queryClient.query({
          ...connectionResourcesQueryOptions(connection),
          staleTime: 0,
        })
      }
    }}
  >
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="sm"
          aria-label="Switch database"
          // oxlint-disable-next-line shadcn/no-restyle -- title-bar pickers sit tighter than a toolbar button
          className="max-w-64 min-w-0 shrink gap-1.5 px-2 max-md:px-1"
        />
      }
    >
      <span data-mask className="text-muted-foreground min-w-8 truncate">
        <ResourceLabel connection={connection} name={current.name} />
      </span>
      <HugeiconsIcon
        icon={UnfoldMoreIcon}
        strokeWidth={2}
        className="text-muted-foreground/70 size-3 shrink-0 max-md:hidden"
      />
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="start"
      className="max-h-[70vh] min-w-48 overflow-auto"
    >
      {children}
    </DropdownMenuContent>
  </DropdownMenu>
)

const ConnectionsBreadcrumb = ({
  onRemove,
}: {
  onRemove: (connection: Connection) => void
}) => {
  const { connectionsCollection, connectionsResourcesCollection } =
    useCollections()
  const { resourceId } = useParams({ strict: false })
  const { data: activeWorkspace } = useActiveWorkspace()
  const { data } = useLiveQuery({
    query: (q) => {
      const query = activeWorkspace
        ? q
            .from({ c: connectionsCollection })
            .where(({ c }) => eq(c.workspaceId, activeWorkspace.id))
        : q.from({ c: connectionsCollection })

      return query
        .innerJoin({ r: connectionsResourcesCollection }, ({ c, r }) =>
          eq(r.connectionId, c.id)
        )
        .select(({ c, r }) => ({ connection: c, resource: r }))
        .orderBy(({ c }) => c.createdAt, 'desc')
    },
  })

  const groups: ConnectionGroup[] = []
  const groupById = new Map<string, ConnectionGroup>()
  for (const { connection, resource } of data) {
    let group = groupById.get(connection.id)
    if (!group) {
      group = { connection, resources: [] }
      groupById.set(connection.id, group)
      groups.push(group)
    }
    group.resources.push(resource)
  }
  for (const group of groups) {
    group.resources.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  }

  const current = data.find(({ resource }) => resource.id === resourceId)
  const currentGroup =
    current &&
    groups.find((group) => group.connection.id === current.connection.id)

  const resourceItems =
    current &&
    currentGroup &&
    currentGroup.resources.length > 1 &&
    currentGroup.resources.map((resource) => (
      <DropdownMenuItem
        key={resource.id}
        render={
          <ConnectionResourceLink resourceId={resource.id} activateOn="click" />
        }
      >
        <span data-mask className="truncate">
          <ResourceLabel connection={current.connection} name={resource.name} />
        </span>
        {resource.id === resourceId && <CurrentTick className="ml-auto" />}
      </DropdownMenuItem>
    ))

  return (
    <>
      <ConnectionsDropdown
        groups={groups}
        current={current?.connection}
        currentResourceId={resourceId}
        onRemove={onRemove}
      >
        {resourceItems && (
          <DropdownMenuGroup className="md:hidden">
            {resourceItems}
            <DropdownMenuSeparator />
          </DropdownMenuGroup>
        )}
      </ConnectionsDropdown>
      {current && resourceItems && (
        <div className="flex min-w-0 items-center max-md:hidden">
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            strokeWidth={2}
            aria-hidden
            className="text-muted-foreground/40 size-3.5 shrink-0"
          />
          <ResourcesDropdown
            connection={current.connection}
            current={current.resource}
          >
            {resourceItems}
          </ResourcesDropdown>
        </div>
      )}
    </>
  )
}

export const ProtectedTitleBar = () => {
  const removeDialogRef =
    useRef<ComponentRef<typeof RemoveConnectionDialog>>(null)
  const { resourceId } = useParams({ strict: false })

  return (
    <div className="flex shrink-0 flex-col">
      <TitleBar className="border-b-border bg-card gap-1.5">
        <div className="flex w-full items-center gap-2 px-2">
          <RemoveConnectionDialog ref={removeDialogRef} />
          <div className="flex min-w-0 flex-1 basis-0 items-center">
            <Link
              to="/"
              aria-label="Home"
              className="hover:bg-foreground/5 shrink-0 rounded-md p-1.5 transition-colors"
            >
              <AppLogo className="text-primary size-4" />
            </Link>
            <div
              className={cn(
                'flex shrink-0 items-center',
                resourceId && 'max-md:hidden'
              )}
            >
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                strokeWidth={2}
                aria-hidden
                className="text-muted-foreground/40 size-3.5 shrink-0"
              />
              <WorkspaceSwitcher />
            </div>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              strokeWidth={2}
              aria-hidden
              className="text-muted-foreground/40 size-3.5 shrink-0"
            />
            <ConnectionsBreadcrumb
              onRemove={(connection) =>
                removeDialogRef.current?.remove(connection)
              }
            />
          </div>
          <div className="flex h-full min-w-0 items-center justify-end gap-1">
            <VersionButton />
            <UpdateButton />
            <AgentHostingIndicator />
            <CommandPaletteButton />
            <RunsOn />
            <OpenInWeb />
            <span className="bg-border mx-1 h-4 w-px shrink-0 self-center first:hidden" />
            <UserButton side="bottom" align="end" />
          </div>
        </div>
      </TitleBar>
    </div>
  )
}
