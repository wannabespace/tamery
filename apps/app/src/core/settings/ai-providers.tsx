import { Delete02Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { getAgentFamily } from '@tamery/shared/ai/provider'
import { Button } from '@tamery/ui/components/button'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { PopoverTrigger } from '@tamery/ui/components/popover'
import { Skeleton } from '@tamery/ui/components/skeleton'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Reorder } from 'motion/react'
import type { MouseEvent } from 'react'
import { useRef, useState } from 'react'

import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import type { AiProvider } from '~/core/user/ai-providers'
import {
  aiProvidersQueryOptions,
  hasOwnAiProvider,
} from '~/core/user/ai-providers'
import { agentsQuery, onlineAgentsQuery } from '~/modules/chat/agent/agents'

import {
  ADD_PROVIDER_TRIGGER,
  AddProviderMenu,
  addProviderMenu,
  providerChoices,
} from './add-ai-provider'
import type { AgentReach } from './ai-provider-description'
import { ProviderRow } from './ai-provider-row'
import type { Editing } from './edit-ai-provider-dialog'
import { EditAiProviderDialog } from './edit-ai-provider-dialog'
import { AI_PROVIDERS_SCOPE, refreshAi } from './refresh-ai'

const NO_ONLINE: readonly string[] = []

const getReach = (
  agentId: string | null,
  local: readonly { id: string }[],
  online: readonly string[]
): AgentReach => {
  if (local.some(({ id }) => id === agentId)) {
    return 'here'
  }
  return online.includes(agentId ?? '') ? 'online' : 'offline'
}

const NO_AGENTS: never[] = []
const NO_PROVIDERS: AiProvider[] = []

export const ProvidersSettings = () => {
  const {
    data: aiProviders = NO_PROVIDERS,
    isError,
    isLoading,
    refetch,
  } = useQuery(aiProvidersQueryOptions)
  const { data: agents = NO_AGENTS } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron,
  })
  const { data: online = NO_ONLINE } = useQuery({
    ...onlineAgentsQuery,
    enabled: aiProviders.some(({ kind }) => kind === 'agent'),
  })
  const [dragged, setDragged] = useState<string[] | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const isAddAsked = useSearch({
    from: '/_protected/settings/$section',
    select: ({ add }) => add === 'provider',
  })
  const navigate = useNavigate()
  const [editing, setEditing] = useState<Editing | null>(null)
  const reorder = useMutation({
    ...rpc.ReorderAiProviders.mutationOptions(),
    meta: { event: 'ai_providers_reordered' },
    onMutate: async ({ ids }) => {
      await queryClient.cancelQueries({
        queryKey: aiProvidersQueryOptions.queryKey,
      })
      queryClient.setQueryData(
        aiProvidersQueryOptions.queryKey,
        (rows) =>
          rows && ids.flatMap((id) => rows.find((row) => row.id === id) ?? [])
      )
    },
    onSettled: refreshAi,
    scope: AI_PROVIDERS_SCOPE,
  })
  const link = useMutation({
    meta: { event: 'acp_agent_linked' },
    mutationFn: ({ args, command, id, name }: (typeof agents)[number]) =>
      rpc.AddAiProvider.call({
        agentId: id,
        family: getAgentFamily([command, ...args]),
        kind: 'agent',
        name,
      }),
    mutationKey: rpc.AddAiProvider.key(),
    onSuccess: refreshAi,
  })
  const removeLocal = useMutation({
    meta: { event: 'acp_agent_removed' },
    mutationFn: async (id: string) =>
      queryClient.setQueryData(
        agentsQuery.queryKey,
        await window.electron?.acp.remove(id)
      ),
    mutationKey: ['electron', 'acp-remove'],
  })

  if (isLoading || (isError && aiProviders.length === 0)) {
    return (
      <SettingsGroup title="Your providers">
        {isError ? (
          <SettingsRow title="Providers didn't load">
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </SettingsRow>
        ) : (
          <SettingsRow
            title={<Skeleton className="h-3.5 w-32" />}
            description={<Skeleton className="h-3 w-56" />}
          />
        )}
      </SettingsGroup>
    )
  }

  const ids = aiProviders.map(({ id }) => id)
  const order = dragged ?? ids
  const move = (id: string, delta: number) => {
    const from = ids.indexOf(id)
    const next = ids.filter((other) => other !== id)
    next.splice(from + delta, 0, id)
    reorder.mutate({ ids: next })
  }
  const unlisted = agents.filter(
    (agent) => !aiProviders.some(({ agentId }) => agentId === agent.id)
  )
  const choices = providerChoices(agents)
  const add = (event: MouseEvent<HTMLElement>) => {
    opener.current = event.currentTarget
  }

  return (
    <>
      <SettingsGroup
        title="Your providers"
        action={
          <PopoverTrigger
            handle={addProviderMenu}
            id={ADD_PROVIDER_TRIGGER}
            render={
              <IconButton
                icon={PlusSignIcon}
                label="Add provider"
                size="icon-xs"
                variant="ghost-muted"
              />
            }
            onClick={add}
          />
        }
      >
        <Reorder.Group
          ref={list}
          as="div"
          axis="y"
          values={order}
          className="border-foreground/6 border-b last:border-b-0"
          onReorder={setDragged}
        >
          {order.flatMap((id, index) => {
            const provider = aiProviders.find((row) => row.id === id)
            return provider
              ? [
                  <ProviderRow
                    key={id}
                    provider={provider}
                    isFirst={index === 0}
                    isLast={index === order.length - 1}
                    isReordering={dragged !== null}
                    reach={getReach(provider.agentId, agents, online)}
                    onMove={(delta) => move(id, delta)}
                    onEdit={(kind) => setEditing({ kind, provider })}
                    onDragEnd={() => {
                      if (dragged && dragged.join(',') !== ids.join(',')) {
                        reorder.mutate({ ids: dragged })
                      }
                      setDragged(null)
                    }}
                  />,
                ]
              : []
          })}
        </Reorder.Group>
        {unlisted.map((agent) => (
          <SettingsRow
            key={agent.id}
            title={<span data-mask>{agent.name}</span>}
            description="On this computer, not in your list"
          >
            <Button
              size="sm"
              variant="outline"
              disabled={link.isPending}
              onClick={() => link.mutate(agent)}
            >
              Add to list
            </Button>
            <IconButton
              icon={Delete02Icon}
              label="Remove from this computer"
              size="icon-xs"
              variant="ghost-muted"
              onClick={() => removeLocal.mutate(agent.id)}
            />
          </SettingsRow>
        ))}
        {!hasOwnAiProvider(aiProviders) && (
          <SettingsRow
            title="Use your own AI"
            description="Add an API key, an OpenAI-compatible endpoint or a coding agent. The chat tries your providers from the top."
          >
            <PopoverTrigger
              handle={addProviderMenu}
              render={<Button size="sm" variant="outline" />}
              onClick={add}
            >
              Add provider
            </PopoverTrigger>
          </SettingsRow>
        )}
      </SettingsGroup>
      <EditAiProviderDialog
        editing={editing}
        onClose={() => setEditing(null)}
      />
      <AddProviderMenu
        defaultOpen={isAddAsked}
        choices={choices}
        finalFocus={() =>
          opener.current?.isConnected
            ? opener.current
            : list.current?.querySelector<HTMLElement>('[role="switch"]')
        }
        onClose={() => {
          if (isAddAsked) {
            void navigate({
              replace: true,
              search: (search) => ({ ...search, add: undefined }),
              to: '.',
            })
          }
        }}
      />
    </>
  )
}
