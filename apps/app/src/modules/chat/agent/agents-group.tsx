import { AiNetworkIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { CommandGroup, CommandItem } from '@tamery/ui/components/command'

import { posthog } from '~/lib/posthog'

import { chatAgentValue } from '../stores'
import { agentRow } from './use-picked-agent'

export const AgentsGroup = ({
  agents,
  onPick,
  pickedId,
  rowRef,
}: {
  agents: { id: string; name: string }[]
  onPick: () => void
  pickedId: string | null
  rowRef: (value: string) => ((row: HTMLElement | null) => void) | undefined
}) =>
  agents.length > 0 && (
    <CommandGroup heading="Your agents">
      {agents.map((agent) => (
        <CommandItem
          key={agent.id}
          ref={rowRef(agentRow(agent.id))}
          value={agentRow(agent.id)}
          keywords={[agent.name, 'Your agents']}
          data-checked={agent.id === pickedId}
          onSelect={() => {
            chatAgentValue.set(agent.id)
            onPick()
            posthog.capture('acp_agent_picked')
          }}
        >
          <HugeiconsIcon icon={AiNetworkIcon} strokeWidth={2} />
          <span data-mask className="truncate">
            {agent.name}
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  )
