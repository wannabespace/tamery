import { Delete02Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { getAgentFamily } from '@tamery/shared/ai-provider'
import { Button } from '@tamery/ui/components/button'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Skeleton } from '@tamery/ui/components/skeleton'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Reorder } from 'motion/react'
import type { MouseEvent } from 'react'
import { useRef, useState } from 'react'

import type { AiProvider } from '~/core/user/ai-providers'
import {
  aiProvidersQueryOptions,
  hasOwnAiProvider,
} from '~/core/user/ai-providers'
import { queryClient } from '~/lib/query-client'
import { rpc } from '~/lib/rpc'
import { agentsQuery } from '~/modules/chat/agent/agents'

import { AddProviderDialog, providerChoices } from './add-ai-provider'
import type { KeyKind } from './ai-key-form'
import { ProviderRow } from './ai-provider-row'
import { AI_PROVIDERS_SCOPE, refreshAi } from './refresh-ai'
import { ReplaceKeyDialog } from './replace-key-dialog'

const NO_AGENTS: never[] = []
const NO_PROVIDERS: AiProvider[] = []

// WARN(contract): Agents run in the window before anything the server runs, so they stay at the top (the server refuses another order).
const agentsFirst = (
  ids: string[],
  providers: readonly { id: string; kind: string }[]
) =>
  ids.toSorted(
    (a, b) =>
      Number(providers.find(({ id }) => id === a)?.kind !== 'agent') -
      Number(providers.find(({ id }) => id === b)?.kind !== 'agent')
  )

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
  const [dragged, setDragged] = useState<string[] | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const isAddAsked = useSearch({
    from: '/_protected/settings/$section',
    select: ({ add }) => add === 'provider',
  })
  const navigate = useNavigate()
  const [replacing, setReplacing] = useState<{
    baseUrl: string | null
    kind: KeyKind
    model: string | null
  } | null>(null)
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
  const isAgent = (id?: string) =>
    aiProviders.some((row) => row.id === id && row.kind === 'agent')
  const move = (id: string, delta: number) => {
    const from = ids.indexOf(id)
    const next = ids.filter((other) => other !== id)
    next.splice(from + delta, 0, id)
    reorder.mutate({ ids: next })
  }
  const unlisted = agents.filter(
    (agent) => !aiProviders.some(({ agentId }) => agentId === agent.id)
  )
  const choices = providerChoices(aiProviders)
  const canAdd = choices.length > 0
  const add = (event: MouseEvent<HTMLElement>) => {
    opener.current = event.currentTarget
    setIsAdding(true)
  }

  return (
    <>
      <SettingsGroup
        title="Your providers"
        action={
          canAdd && (
            <IconButton
              icon={PlusSignIcon}
              label="Add provider"
              size="icon-xs"
              variant="ghost-muted"
              onClick={add}
            />
          )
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
                    isFirst={
                      index === 0 || isAgent(order[index - 1]) !== isAgent(id)
                    }
                    isLast={
                      index === order.length - 1 ||
                      isAgent(order[index + 1]) !== isAgent(id)
                    }
                    isOnly={order.length === 1}
                    isLocal={agents.some(
                      (agent) => agent.id === provider.agentId
                    )}
                    onMove={(delta) => move(id, delta)}
                    onReplace={(kind) =>
                      setReplacing({
                        baseUrl: provider.baseUrl,
                        kind,
                        model: provider.model,
                      })
                    }
                    onDragEnd={() => {
                      const next = dragged && agentsFirst(dragged, aiProviders)
                      if (next && next.join(',') !== ids.join(',')) {
                        reorder.mutate({ ids: next })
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
            start={<span aria-hidden className="w-0.5 shrink-0" />}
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
        {canAdd && !hasOwnAiProvider(aiProviders) && (
          <SettingsRow
            title="Use your own AI"
            description="Add an API key, an OpenAI-compatible endpoint or a coding agent. The chat tries your providers from the top."
          >
            <Button size="sm" variant="outline" onClick={add}>
              Add provider
            </Button>
          </SettingsRow>
        )}
      </SettingsGroup>
      <ReplaceKeyDialog
        replacing={replacing}
        onClose={() => setReplacing(null)}
      />
      <AddProviderDialog
        open={isAdding || (isAddAsked && canAdd)}
        choices={choices}
        finalFocus={() =>
          opener.current?.isConnected
            ? opener.current
            : list.current?.querySelector<HTMLElement>('[role="switch"]')
        }
        onClose={() => {
          setIsAdding(false)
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
