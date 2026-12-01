import { AiNetworkIcon, ApiIcon } from '@hugeicons/core-free-icons'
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
} from '@tamery/ui/components/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { useRef, useState } from 'react'

import type { AiProvider } from '~/core/user/ai-providers'
import { AddAgentForm } from '~/modules/chat/agent/add-agent-form'

import type { KeyKind } from './ai-key-form'
import { AiKeyForm } from './ai-key-form'

type Choice = { kind: KeyKind } | { kind: 'agent'; preset?: AgentPreset }

interface ProviderChoice {
  choice: Choice
  description: string
  group: (typeof GROUPS)[number]
  icon: ReactNode
  name: string
}

const GROUPS = ['API key', 'Coding agent', 'Other'] as const

const KEY_DESCRIPTIONS: Record<AiKeyProvider, string> = {
  anthropic: 'Claude models',
  google: 'Gemini models',
  openai: 'GPT models',
  openrouter: 'Models from every maker, one key',
}

export const providerChoices = (providers: AiProvider[]): ProviderChoice[] => {
  const isAdded = (kind: string) =>
    providers.some((provider) => provider.kind === kind)
  return [
    ...objectEntries(AI_KEY_PROVIDERS)
      .filter(([kind]) => !isAdded(kind))
      .map(([kind, name]) => ({
        choice: { kind },
        description: KEY_DESCRIPTIONS[kind],
        group: 'API key' as const,
        icon: <AiProviderIcon provider={name} />,
        name,
      })),
    ...(window.electron
      ? [
          ...AGENT_PRESETS.map((preset) => ({
            choice: { kind: 'agent' as const, preset },
            description: preset.command,
            group: 'Coding agent' as const,
            icon: <AiProviderIcon provider={preset.family} />,
            name: preset.name,
          })),
          {
            choice: { kind: 'agent' as const },
            description: 'Any other ACP agent, by its command',
            group: 'Coding agent' as const,
            icon: <HugeiconsIcon icon={AiNetworkIcon} strokeWidth={2} />,
            name: 'Custom agent',
          },
        ]
      : []),
    ...(isAdded('endpoint')
      ? []
      : [
          {
            choice: { kind: 'endpoint' as const },
            description: 'Any OpenAI-compatible API',
            group: 'Other' as const,
            icon: <HugeiconsIcon icon={ApiIcon} strokeWidth={2} />,
            name: CUSTOM_ENDPOINT,
          },
        ]),
  ]
}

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
  const current = useRef<Choice | null>(null)
  const [search, setSearch] = useState('')
  const [highlighted, setHighlighted] = useState('')
  const reduceMotion = useReducedMotion()
  const choices = all.filter((item) =>
    matchesSearch(search, item.name, item.description, item.group)
  )
  const value = choices.some(({ name }) => name === highlighted)
    ? highlighted
    : (choices[0]?.name ?? '')
  const show = (next: Choice | null) => {
    current.current = next
    setChoice(next)
  }
  const closeFrom = (launched: Choice) => () => {
    if (current.current === launched) {
      onClose()
    }
  }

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
            show(null)
          } else {
            setSearch('')
          }
          return
        }
        onClose()
      }}
      onOpenChangeComplete={(next) => {
        if (!next) {
          show(null)
          setSearch('')
        }
      }}
    >
      <DialogContent finalFocus={finalFocus}>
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
            className="grid gap-4"
          >
            {choice?.kind === 'agent' && (
              <AddAgentForm
                preset={choice.preset}
                onAdded={closeFrom(choice)}
              />
            )}
            {choice && choice.kind !== 'agent' && (
              <AiKeyForm
                kind={choice.kind}
                replaces={false}
                onSaved={closeFrom(choice)}
              />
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
                  label="Providers"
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
                  <CommandList className="h-80 max-h-none">
                    <CommandEmpty>No providers found</CommandEmpty>
                    {GROUPS.map((group) => {
                      const items = choices.filter(
                        (item) => item.group === group
                      )
                      return (
                        items.length > 0 && (
                          <CommandGroup key={group} heading={group}>
                            {items.map((item) => (
                              <CommandItem
                                key={item.name}
                                ref={item.name === value ? showRow : undefined}
                                value={item.name}
                                onSelect={() => show(item.choice)}
                              >
                                {item.icon}
                                <span className="flex min-w-0 flex-col">
                                  {item.name}
                                  <span className="text-muted-foreground truncate text-xs">
                                    {item.description}
                                  </span>
                                </span>
                              </CommandItem>
                            ))}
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
