import {
  AiNetworkIcon,
  ApiIcon,
  Refresh01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type {
  AgentFamily,
  AgentPreset,
  AiKeyProvider,
} from '@tamery/shared/ai/provider'
import {
  AGENT_PRESETS,
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  makerName,
} from '@tamery/shared/ai/provider'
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
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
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

const GROUPS = ['Coding agent', 'API key', 'Other'] as const

const KEY_KEYWORDS: Record<AiKeyProvider, string> = {
  anthropic: 'Anthropic',
  google: 'Gemini',
  openai: 'GPT',
  openrouter: 'Claude GPT Gemini Grok',
  xai: 'Grok',
}

const AGENT_KEYWORDS: Record<AgentFamily, string> = {
  Anthropic: 'ACP subscription Anthropic Claude Pro Max',
  Google: 'ACP subscription Gemini Google AI Pro',
  OpenAI: 'ACP subscription ChatGPT Plus Pro',
  xAI: 'ACP subscription SuperGrok X Premium',
}

export const providerChoices = (
  providers: readonly AiProvider[]
): ProviderChoice[] => {
  const isAdded = (kind: string) =>
    providers.some((provider) => provider.kind === kind)
  return [
    ...objectEntries(AI_KEY_PROVIDERS)
      .filter(([kind]) => !isAdded(kind))
      .map(([kind, maker]) => ({
        choice: { kind },
        group: 'API key' as const,
        icon: <AiProviderIcon provider={maker} />,
        keywords: KEY_KEYWORDS[kind],
        name: makerName(maker),
      })),
    ...(window.electron
      ? [
          ...AGENT_PRESETS.map((preset) => ({
            choice: { kind: 'agent' as const, preset },
            group: 'Coding agent' as const,
            icon: <AiProviderIcon provider={preset.family} />,
            keywords: AGENT_KEYWORDS[preset.family],
            name: preset.name,
          })),
          {
            choice: { kind: 'agent' as const },
            group: 'Coding agent' as const,
            icon: <HugeiconsIcon icon={AiNetworkIcon} strokeWidth={2} />,
            keywords: 'ACP command',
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

const CHECK_AGAIN = 'Check again'

const SLIDE_OFFSET = 12
const slide = {
  center: { opacity: 1, x: 0 },
  enter: (direction: number) => ({ opacity: 0, x: direction * SLIDE_OFFSET }),
  exit: { opacity: 0, transition: { duration: 0 } },
}

// WARN(engine): cmdk points aria-activedescendant and scrolls a step behind a controlled value, and rewrites it after commit, so the row re-points it next frame.
const showRow = (row: HTMLElement | null) => {
  if (!row) {
    return
  }
  const point = () => {
    for (const owner of row
      .closest('[cmdk-root]')
      ?.querySelectorAll('[cmdk-input], [cmdk-list]') ?? []) {
      owner.setAttribute('aria-activedescendant', row.id)
    }
  }
  point()
  requestAnimationFrame(point)
  if (!row.matches(':hover')) {
    row.scrollIntoView({ block: 'nearest' })
  }
}

export const AddProviderDialog = ({
  choices: all,
  finalFocus,
  onClose,
  open,
}: {
  choices: ProviderChoice[]
  finalFocus: () => HTMLElement | null | undefined
  onClose: () => void
  open: boolean
}) => {
  const [choice, setChoice] = useState<Choice | null>(null)
  const [search, setSearch] = useState('')
  const [highlighted, setHighlighted] = useState('')
  const reduceMotion = useReducedMotion()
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
    mutationKey: ['electron', 'acp-detect'],
  })
  const choices = all.filter((item) =>
    matchesSearch(search, item.name, item.group, item.keywords)
  )
  const canRecheck = Object.keys(unavailable).length > 0
  const isDisabled = ({ choice: item }: ProviderChoice) =>
    item.kind === 'agent' &&
    !!item.preset &&
    (isPending || !!unavailable[item.preset.id])
  const rows = GROUPS.flatMap((group) => [
    ...choices
      .filter((item) => item.group === group && !isDisabled(item))
      .map(({ name }) => name),
    ...(group === 'Coding agent' && canRecheck && !recheck.isPending
      ? [CHECK_AGAIN]
      : []),
  ])
  const value = rows.includes(highlighted) ? highlighted : (rows[0] ?? '')
  const rowRef = (name: string) => (name === value ? showRow : undefined)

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
      <DialogContent
        finalFocus={finalFocus}
        className="flex max-h-[calc(100svh-2rem)] flex-col"
      >
        <AnimatePresence
          initial={false}
          mode="popLayout"
          custom={choice ? 1 : -1}
        >
          <motion.div
            key={choice ? 'form' : 'list'}
            custom={choice ? 1 : -1}
            variants={slide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              duration: reduceMotion ? 0 : 0.16,
              ease: [0.32, 0.72, 0, 1],
            }}
            className="flex min-h-0 flex-col gap-4"
          >
            {choice?.kind === 'agent' &&
              (choice.preset ? (
                <AddPresetStep preset={choice.preset} onAdded={onClose} />
              ) : (
                <AddAgentForm onAdded={onClose} />
              ))}
            {choice && choice.kind !== 'agent' && (
              <AiKeyForm
                kind={choice.kind}
                replaces={false}
                onSaved={onClose}
              />
            )}
            {!choice && (
              <>
                <DialogHeader>
                  <DialogTitle>Add a provider</DialogTitle>
                  <DialogDescription>
                    The chat tries your providers from the top.
                    {window.electron &&
                      ' A coding agent answers on your own Claude, ChatGPT, Gemini or Grok plan.'}
                  </DialogDescription>
                </DialogHeader>
                <Command
                  loop
                  label="Providers"
                  shouldFilter={false}
                  variant="dialog"
                  value={value}
                  onValueChange={setHighlighted}
                >
                  <CommandInput
                    autoFocus
                    variant="dialog"
                    placeholder="Search providers"
                    value={search}
                    onValueChange={setSearch}
                  />
                  <CommandList className="h-112 max-h-none">
                    <CommandEmpty>No providers found</CommandEmpty>
                    {GROUPS.map((group) => {
                      const items = choices.filter(
                        (item) => item.group === group
                      )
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
                                  ref={rowRef(item.name)}
                                  value={item.name}
                                  disabled={isDisabled(item)}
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
                            {group === 'Coding agent' && canRecheck && (
                              <CommandItem
                                ref={rowRef(CHECK_AGAIN)}
                                value={CHECK_AGAIN}
                                disabled={recheck.isPending}
                                onSelect={() => recheck.mutate()}
                              >
                                <HugeiconsIcon
                                  icon={Refresh01Icon}
                                  strokeWidth={2}
                                />
                                {CHECK_AGAIN}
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
          </motion.div>
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  )
}
