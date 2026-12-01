import { Delete02Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { queryClient } from '~/lib/query-client'

import { AddAgentDialog } from './add-agent-dialog'
import { agentsQuery } from './agents'

export const AgentsSettings = () => {
  const { data: agents } = useQuery(agentsQuery)
  const [isAdding, setIsAdding] = useState(false)
  const { mutate: remove } = useMutation({
    meta: { event: 'acp_agent_removed' },
    mutationFn: async (id: string) => await window.electron?.acp.remove(id),
    onError: (error) => toast.error(error.message),
    onSuccess: (next) => queryClient.setQueryData(agentsQuery.queryKey, next),
  })

  if (!agents) {
    return null
  }

  return (
    <>
      <SettingsGroup
        title="Your agents"
        action={
          agents.length > 0 && (
            <IconButton
              icon={PlusSignIcon}
              label="Add an agent"
              size="icon-xs"
              variant="ghost-muted"
              onClick={() => setIsAdding(true)}
            />
          )
        }
      >
        {agents.map((agent) => (
          <SettingsRow
            key={agent.id}
            title={<span data-mask>{agent.name}</span>}
            description={
              <InlineCode data-mask>
                {[agent.command, ...agent.args].join(' ')}
              </InlineCode>
            }
          >
            <IconButton
              icon={Delete02Icon}
              label="Remove"
              size="icon-xs"
              variant="ghost-destructive"
              onClick={() => remove(agent.id)}
            />
          </SettingsRow>
        ))}
        {agents.length === 0 && (
          <SettingsRow
            title="No agents yet"
            description="Chat with your own coding agent, such as Claude Code or Gemini CLI, through the Agent Client Protocol. It runs on this computer under your own account and spends no Tamery AI credits."
          >
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsAdding(true)}
            >
              <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
              Add agent
            </Button>
          </SettingsRow>
        )}
      </SettingsGroup>
      <AddAgentDialog open={isAdding} onClose={() => setIsAdding(false)} />
    </>
  )
}
