import { ComputerPhoneSyncIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { cn } from '@tamery/ui/utils/cn'
import { queryOptions, useMutation, useQuery } from '@tanstack/react-query'

import { Link } from '~/components/link'
import { posthog } from '~/core/analytics/posthog'
import { queryClient, trackMutation } from '~/core/api/query-client'
import { thisMachineQuery } from '~/core/runtime/machine/pairing'
import { agentsQuery } from '~/modules/chat/agent/agents'

type AgentHostStatus = Awaited<
  ReturnType<NonNullable<Window['electron']>['agentHost']['status']>
>

/** WARN(contract): Main is its only writer and pushes every change, so it is never refetched. */
const agentHostQuery = queryOptions({
  gcTime: Infinity,
  queryFn: async () => (await window.electron?.agentHost.status()) ?? null,
  queryKey: ['agent-host'],
  staleTime: Infinity,
})

const keepStatus = (status: AgentHostStatus) =>
  queryClient.setQueryData(agentHostQuery.queryKey, status)

window.electron?.agentHost.onStatus(keepStatus)
window.electron?.agentHost.onDecided((decided) =>
  posthog.capture('agent_ask_answered_here', decided)
)

const useAgentHosting = () => {
  const { data: status } = useQuery({
    ...agentHostQuery,
    enabled: !!window.electron,
  })
  const { data: agents } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron,
  })
  const { data: machineStatus } = useQuery({
    ...thisMachineQuery,
    enabled: !!window.electron,
  })
  return {
    hasAgents: !!agents && agents.length > 0,
    isMachineOn: machineStatus?.status === 'on',
    status,
  }
}

const describeHosting = ({
  isMachineOn,
  status,
}: {
  isMachineOn: boolean
  status: AgentHostStatus
}) => {
  if (!status.hosting) {
    return 'Off. Agents added here answer only in Tamery on this computer.'
  }
  if (!isMachineOn) {
    return 'Needs Settings → Machines → This computer on, so your other devices can reach it.'
  }
  return 'Tamery on the web and your other computers that this one lets use its agents, once connected in Settings → Machines, can chat with agents added here. Every Allow is asked here.'
}

export const AgentHostingSettings = () => {
  const { hasAgents, isMachineOn, status } = useAgentHosting()
  const setHosting = useMutation(
    trackMutation('agent_hosting_set', (hosting: boolean) => ({ hosting }), {
      mutationFn: async (hosting: boolean) =>
        await window.electron?.agentHost.setHosting(hosting),
      mutationKey: ['electron', 'agent-hosting'],
      onSuccess: (next) => next && keepStatus(next),
    })
  )
  const pickFolder = useMutation({
    meta: { event: 'agent_folder_picked' },
    mutationFn: async () => await window.electron?.agentHost.pickFolder(),
    mutationKey: ['electron', 'agent-folder'],
    onSuccess: (next) => next && keepStatus(next),
  })
  if (!window.electron || !status || !hasAgents) {
    return null
  }

  return (
    <SettingsGroup title="Your other devices">
      <SettingsRow
        htmlFor="agent-hosting"
        title="Chat with agents on this computer"
        description={describeHosting({ isMachineOn, status })}
      >
        <Switch
          id="agent-hosting"
          size="sm"
          checked={status.hosting}
          disabled={setHosting.isPending}
          onCheckedChange={(hosting) => setHosting.mutate(hosting)}
        />
      </SettingsRow>
      <SettingsRow
        title="Agent folder"
        description={
          <span data-mask className="wrap-break-word">
            {status.folder}
          </span>
        }
      >
        <Button
          size="sm"
          variant="outline"
          disabled={pickFolder.isPending}
          onClick={() => pickFolder.mutate()}
        >
          Choose…
        </Button>
      </SettingsRow>
    </SettingsGroup>
  )
}

export const AgentHostingIndicator = () => {
  const { hasAgents, isMachineOn, status } = useAgentHosting()
  if (!status?.hosting || !hasAgents || !isMachineOn) {
    return null
  }
  const isAnswering = status.active > 0

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Agents on this computer"
            render={
              <Link
                to="/settings/$section"
                params={{ section: 'ai' }}
                activateOn="click"
              />
            }
          />
        }
      >
        <HugeiconsIcon
          icon={ComputerPhoneSyncIcon}
          strokeWidth={2}
          className={cn(isAnswering && 'text-primary')}
        />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {isAnswering
          ? 'An agent here is answering a chat from another device'
          : 'Your other devices can chat with agents on this computer'}
      </TooltipContent>
    </Tooltip>
  )
}
