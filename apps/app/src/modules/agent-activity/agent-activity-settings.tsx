import { Activity01Icon, Delete02Icon } from '@hugeicons/core-free-icons'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { IconEmpty } from '@tamery/ui/components/custom/icon-empty'
import { ScrollArea } from '@tamery/ui/components/custom/scroll-area'
import { SettingsGroup } from '@tamery/ui/components/custom/settings-group'
import { smallItemInsetClassName } from '@tamery/ui/components/item'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@tamery/ui/components/select'
import { cn } from '@tamery/ui/lib/utils'
import { useLiveQuery } from '@tanstack/react-db'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { useCollections } from '~/core/collections'
import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'
import { clientLabel } from '~/modules/mcp/clients'

import { ActivityRow } from './activity-row'
import { agentActivityQuery } from './agent-activity-query'
import { CallDialog } from './call-dialog'
import type { ActivityEntry } from './call-title'

export const AgentActivitySettings = () => {
  const { connectionsCollection } = useCollections()
  const { data: connections } = useLiveQuery({
    query: (q) => q.from({ connection: connectionsCollection }),
  })
  const { data: calls, dataUpdatedAt } = useQuery(agentActivityQuery)
  const { mutate: clear } = useMutation({
    meta: { event: 'agent_activity_cleared' },
    mutationFn: async () => await window.electron?.agentActivity.clear(),
    onError: (error) => toast.error(error.message),
    onSuccess: (next) =>
      queryClient.setQueryData(agentActivityQuery.queryKey, next),
  })
  const [agent, setAgent] = useState<string | null>(null)
  const [connectionId, setConnectionId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [entry, setEntry] = useState<ActivityEntry | null>(null)

  if (!calls) {
    return null
  }

  const getConnection = (id: string | null) =>
    connections.find((connection) => connection.id === id) ?? null
  const agents = [
    { label: 'All agents', value: null },
    ...[...new Set(calls.map((call) => call.agent))].map((name) => ({
      label: clientLabel(name),
      value: name,
    })),
  ]
  const connectionItems = [
    { label: 'All connections', value: null },
    ...[...new Set(calls.flatMap((call) => call.connectionId ?? []))].map(
      (id) => {
        const connection = getConnection(id)
        return {
          label: connection
            ? [connection.name, connection.label].filter(Boolean).join(' · ')
            : 'Unknown connection',
          value: id,
        }
      }
    ),
  ]
  const shown = calls.filter(
    (call) =>
      (agent === null || call.agent === agent) &&
      (connectionId === null || call.connectionId === connectionId)
  )

  return (
    <>
      <p
        className={cn(smallItemInsetClassName, 'text-muted-foreground text-sm')}
      >
        Every call your agents make to your databases, from MCP clients and
        Tamery AI, kept on this device. The rows they read are never stored.
      </p>
      {calls.length === 0 ? (
        <IconEmpty
          icon={Activity01Icon}
          title="No agent activity yet"
          description="Calls show up here when an agent reads or changes a connection."
        />
      ) : (
        <SettingsGroup
          title={`${shown.length} of ${calls.length} calls`}
          action={
            <div className="flex items-center gap-1">
              <Select
                items={agents}
                value={agent}
                onValueChange={(value) => {
                  posthog.capture('agent_activity_filtered', { by: 'agent' })
                  setAgent(value)
                }}
              >
                <SelectTrigger size="sm" aria-label="Agent" className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent size="sm">
                  {agents.map(({ label, value }) => (
                    <SelectItem key={label} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                items={connectionItems}
                value={connectionId}
                onValueChange={(value) => {
                  posthog.capture('agent_activity_filtered', {
                    by: 'connection',
                  })
                  setConnectionId(value)
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Connection"
                  data-mask
                  className="w-48"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent size="sm" data-mask>
                  {connectionItems.map(({ label, value }) => (
                    <SelectItem key={value ?? label} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <IconButton
                icon={Delete02Icon}
                label="Clear activity"
                size="icon-xs"
                variant="ghost-muted"
                onClick={() => {
                  setAgent(null)
                  setConnectionId(null)
                  clear()
                }}
              />
            </div>
          }
        >
          <ScrollArea className="max-h-120">
            {shown.map((call) => {
              const shownEntry = {
                call,
                connection: getConnection(call.connectionId),
              }
              return (
                <ActivityRow
                  key={call.id}
                  entry={shownEntry}
                  now={dataUpdatedAt}
                  onOpen={() => {
                    posthog.capture('agent_activity_query_opened', {
                      tool: call.tool,
                    })
                    setEntry(shownEntry)
                    setOpen(true)
                  }}
                />
              )
            })}
          </ScrollArea>
        </SettingsGroup>
      )}
      <CallDialog entry={entry} open={open} onOpenChange={setOpen} />
    </>
  )
}
