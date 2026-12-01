import {
  AiNetworkIcon,
  ApiIcon,
  Refresh01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { AgentPreset, AiKeyProvider } from '@tamery/shared/ai-provider'
import {
  AGENT_PRESETS,
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
} from '@tamery/shared/ai-provider'
import { matchesSearch, objectEntries } from '@tamery/shared/utils'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@tamery/ui/components/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'
import { Spinner } from '@tamery/ui/components/spinner'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useState } from 'react'

import type { AiProvider } from '~/core/user/ai-providers'
import { queryClient } from '~/lib/query-client'
import { AddAgentForm } from '~/modules/chat/agent/add-agent-form'
import { AddPresetStep } from '~/modules/chat/agent/add-preset-step'
import { unavailablePresetsQuery } from '~/modules/chat/agent/agents'

import type { KeyKind } from './ai-key-form'
import { AiKeyForm } from './ai-key-form'

type Choice = { kind: KeyKind } | { kind: 'agent'; preset?: AgentPreset }

interface ProviderChoice {
  choice: Choice
  group: (typeof GROUPS)[number]
  icon: ReactNode
  keywords: string
  name: string
}

const GROUPS = ['API key', 'Coding agent', 'Other'] as const

const KEY_KEYWORDS: Record<AiKeyProvider, string> = {
  anthropic: 'Claude',
  google: 'Gemini',
  openai: 'GPT',
  openrouter: 'Claude GPT Gemini',
}

export const providerChoices = (providers: AiProvider[]): ProviderChoice[] => {
  const isAdded = (kind: string) =>
    providers.some((provider) => provider.kind === kind)
  return [
    ...objectEntries(AI_KEY_PROVIDERS)
      .filter(([kind]) => !isAdded(kind))
      .map(([kind, name]) => ({
        choice: { kind },
        group: 'API key' as const,
        icon: <AiProviderIcon provider={name} />,
        keywords: KEY_KEYWORDS[kind],
        name,
      })),
    ...(window.electron
      ? [
          ...AGENT_PRESETS.map((preset) => ({
            choice: { kind: 'agent' as const, preset },
            group: 'Coding agent' as const,
            icon: <AiProviderIcon provider={preset.family} />,
            keywords: 'ACP',
            name: preset.name,
          })),
          {
            choice: { kind: 'agent' as const },
            group: 'Coding agent' as const,
            icon: <HugeiconsIcon icon={AiNetworkIcon} strokeWidth={2} />,
            keywords: 'ACP',
            name: 'Custom agent',
          },
        ]
      : []),
    ...(isAdded('endpoint')
      ? []
      : [
          {
            choice: { kind: 'endpoint' as const },
            group: 'Other' as const,
            icon: <HugeiconsIcon icon={ApiIcon} strokeWidth={2} />,
            keywords: 'OpenAI-compatible',
            name: CUSTOM_ENDPOINT,
          },
        ]),
  ]
}

export const AddProviderDialog = ({
  onClose,
  open,
  providers,
}: {
  onClose: () => void
  open: boolean
  providers: AiProvider[]
}) => {
  const [choice, setChoice] = useState<Choice | null>(null)
  const [search, setSearch] = useState('')
  const [highlighted, setHighlighted] = useState('')
  const { data: unavailable = {}, isPending } = useQuery({
    ...unavailablePresetsQuery,
    enabled: open && !!window.electron,
  })
  const recheck = useMutation({
    meta: { event: 'ai_agents_rechecked' },
    mutationFn: async () =>
      queryClient.setQueryData(
        unavailablePresetsQuery.queryKey,
        (await window.electron?.acp.detect(true)) ?? {}
      ),
  })
  const choices = providerChoices(providers).filter((item) =>
    matchesSearch(search, item.name, item.group, item.keywords)
  )
  const value = choices.some(({ name }) => name === highlighted)
    ? highlighted
    : (choices[0]?.name ?? '')

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        if (next) {
          return
        }
        if (details.reason === 'escape-key' && (choice || search)) {
          details.cancel()
          if (choice) {
            setChoice(null)
          } else {
            setSearch('')
          }
          return
        }
        onClose()
      }}
      onOpenChangeComplete={(next) => {
        if (!next) {
          setChoice(null)
          setSearch('')
        }
      }}
    >
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col">
        {choice?.kind === 'agent' &&
          (choice.preset ? (
            <AddPresetStep preset={choice.preset} onAdded={onClose} />
          ) : (
            <AddAgentForm onAdded={onClose} />
          ))}
        {choice && choice.kind !== 'agent' && (
          <AiKeyForm kind={choice.kind} replaces={false} onSaved={onClose} />
        )}
        {!choice && (
          <>
            <DialogHeader>
              <DialogTitle>Add a provider</DialogTitle>
              <DialogDescription>
                The chat tries your providers from the top.
              </DialogDescription>
            </DialogHeader>
            <Command
              loop
              shouldFilter={false}
              variant="transparent"
              value={value}
              onValueChange={setHighlighted}
            >
              <CommandInput
                autoFocus
                placeholder="Search providers"
                value={search}
                onValueChange={setSearch}
              />
              <CommandList className="h-112 max-h-none">
                <CommandEmpty>No providers found</CommandEmpty>
                {GROUPS.map((group) => {
                  const items = choices.filter((item) => item.group === group)
                  return (
                    items.length > 0 && (
                      <CommandGroup key={group} heading={group}>
                        {items.map((item) => {
                          const preset =
                            item.choice.kind === 'agent'
                              ? item.choice.preset
                              : undefined
                          const reason = preset && unavailable[preset.id]
                          return (
                            <CommandItem
                              key={item.name}
                              value={item.name}
                              disabled={!!preset && (isPending || !!reason)}
                              onSelect={() => setChoice(item.choice)}
                            >
                              {item.icon}
                              <span className="min-w-0 truncate">
                                {item.name}
                              </span>
                              {preset && isPending && (
                                <Spinner className="ml-auto" />
                              )}
                              {reason && (
                                <CommandShortcut className="truncate">
                                  {reason}
                                </CommandShortcut>
                              )}
                            </CommandItem>
                          )
                        })}
                        {group === 'Coding agent' &&
                          Object.keys(unavailable).length > 0 && (
                            <CommandItem
                              value="Check again"
                              disabled={recheck.isPending}
                              onSelect={() => recheck.mutate()}
                            >
                              <HugeiconsIcon
                                icon={Refresh01Icon}
                                strokeWidth={2}
                              />
                              Check again
                              {recheck.isPending && (
                                <Spinner className="ml-auto" />
                              )}
                            </CommandItem>
                          )}
                      </CommandGroup>
                    )
                  )
                })}
              </CommandList>
            </Command>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
