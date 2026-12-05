import { Activity01Icon, Delete02Icon } from '@hugeicons/core-free-icons'
import type { AgentCall } from '@tamery/shared/ai/agent-activity'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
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
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'

import { ActivityRow } from './activity-row'
import { agentActivityQuery, useAgentActivity } from './agent-activity-query'
import { CallDialog } from './call-dialog'
import { agentLabel, connectionLabel } from './call-title'

const agentKey = ({ agent, source }: AgentCall) => `${source}:${agent}`

const newestBy = <T,>(items: readonly T[], key: (item: T) => string | null) => {
  const newest = new Map<string, T>()
  for (const item of items) {
    const value = key(item)
    if (value !== null && !newest.has(value)) {
      newest.set(value, item)
    }
  }
  return [...newest]
}

export const AgentActivitySettings = () => {
  const { data: calls, dataUpdatedAt } = useAgentActivity()
  const [confirming, setConfirming] = useState(false)
  const { mutate: clear } = useMutation({
    meta: { event: 'agent_activity_cleared' },
    mutationFn: async () => await window.electron?.agentActivity.clear(),
    onError: (error) => toast.error(error.message),
    onSuccess: () => {
      setConfirming(false)
      queryClient.setQueryData(agentActivityQuery.queryKey, [])
    },
  })
  const [agent, setAgent] = useState<string | null>(null)
  const [connectionId, setConnectionId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [shownCall, setShownCall] = useState<AgentCall | null>(null)

  if (!calls) {
    return null
  }

  const agents = [
    { label: 'All agents', value: null },
    ...newestBy(calls, agentKey).map(([value, call]) => ({
      label: agentLabel(call),
      value,
    })),
  ]
  const connections = [
    { label: 'All connections', value: null },
    ...newestBy(calls, (call) => call.connection?.id ?? null).map(
      ([value, call]) => ({ label: connectionLabel(call.connection), value })
    ),
  ]
  const shownAgent = agents.some(({ value }) => value === agent) ? agent : null
  const shownConnectionId = connections.some(
    ({ value }) => value === connectionId
  )
    ? connectionId
    : null
  const shown = calls.filter(
    (call) =>
      (shownAgent === null || agentKey(call) === shownAgent) &&
      (shownConnectionId === null || call.connection?.id === shownConnectionId)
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
                value={shownAgent}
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
                    <SelectItem key={value ?? ''} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                items={connections}
                value={shownConnectionId}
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
                <SelectContent size="sm">
                  {connections.map(({ label, value }) => (
                    <SelectItem
                      key={value ?? ''}
                      value={value}
                      data-mask={value === null ? undefined : true}
                    >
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
                onClick={() => setConfirming(true)}
              />
            </div>
          }
        >
          {shown.length === 0 ? (
            <IconEmpty
              icon={Activity01Icon}
              title="No calls match"
              description="No call in the log has this agent and connection."
            />
          ) : (
            <ScrollArea className="max-h-120">
              {shown.map((call) => (
                <ActivityRow
                  key={call.id}
                  call={call}
                  now={dataUpdatedAt}
                  onOpen={() => {
                    posthog.capture('agent_activity_query_opened', {
                      tool: call.tool,
                    })
                    setShownCall(call)
                    setOpen(true)
                  }}
                />
              ))}
            </ScrollArea>
          )}
        </SettingsGroup>
      )}
      <CallDialog call={shownCall} open={open} onOpenChange={setOpen} />
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear agent activity?</AlertDialogTitle>
            <AlertDialogDescription>
              Every call in the log is deleted from this device. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setAgent(null)
                setConnectionId(null)
                clear()
              }}
            >
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
