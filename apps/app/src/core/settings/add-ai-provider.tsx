import { AiNetworkIcon, ApiIcon } from '@hugeicons/core-free-icons'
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
import { Dialog, DialogContent } from '@tamery/ui/components/dialog'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'
import {
  createPopoverHandle,
  Popover,
  PopoverContent,
} from '@tamery/ui/components/popover'
import { Spinner } from '@tamery/ui/components/spinner'
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useState } from 'react'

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
  isAdded?: boolean
  keywords: string
  name: string
}

const GROUPS = ['Coding agent', 'API key', 'Other'] as const

const KEY_KEYWORDS: Record<AiKeyProvider, string> = {
  claude: 'Anthropic',
  google: 'Gemini',
  openai: 'GPT',
  openrouter: 'Claude GPT Gemini Grok',
  xai: 'Grok',
}

const AGENT_KEYWORDS: Record<AgentFamily, string> = {
  Claude: 'ACP subscription Anthropic Claude Pro Max',
  Google: 'ACP subscription Gemini Google AI Pro',
  OpenAI: 'ACP subscription ChatGPT Plus Pro',
  xAI: 'ACP subscription SuperGrok X Premium',
}

export const providerChoices = (
  agents: readonly { args: string[]; command: string }[]
): ProviderChoice[] => [
  ...objectEntries(AI_KEY_PROVIDERS).map(([kind, name]) => ({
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
          isAdded: agents.some(
            ({ args, command }) =>
              [command, ...args].join(' ') === preset.command
          ),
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
  {
    choice: { kind: 'endpoint' as const },
    group: 'Other' as const,
    icon: <HugeiconsIcon icon={ApiIcon} strokeWidth={2} />,
    keywords: 'OpenAI-compatible',
    name: CUSTOM_ENDPOINT,
  },
]

export const ADD_PROVIDER_TRIGGER = 'add-provider'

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

export const addProviderMenu = createPopoverHandle()

export const AddProviderMenu = ({
  choices: all,
  defaultOpen,
  finalFocus,
  onClose,
}: {
  choices: ProviderChoice[]
  defaultOpen: boolean
  finalFocus: () => HTMLElement | null | undefined
  onClose: () => void
}) => {
  const [choice, setChoice] = useState<Choice | null>(null)
  const { shown, ...popup } = usePopupValue(choice)
  const [isOpen, setIsOpen] = useState(defaultOpen)
  const [search, setSearch] = useState('')
  const [highlighted, setHighlighted] = useState('')
  const { data: unavailable = {}, isPending } = useQuery({
    ...unavailablePresetsQuery,
    enabled: isOpen && !!window.electron,
  })
  const choices = all.filter((item) =>
    matchesSearch(search, item.name, item.group, item.keywords)
  )
  const isDisabled = ({ choice: item, isAdded }: ProviderChoice) =>
    !!isAdded ||
    (item.kind === 'agent' &&
      !!item.preset &&
      (isPending || !!unavailable[item.preset.id]))
  const rows = GROUPS.flatMap((group) =>
    choices
      .filter((item) => item.group === group && !isDisabled(item))
      .map(({ name }) => name)
  )
  const value = rows.includes(highlighted) ? highlighted : (rows[0] ?? '')
  const rowRef = (name: string) => (name === value ? showRow : undefined)
  const close = () => setChoice(null)

  return (
    <>
      <Popover
        handle={addProviderMenu}
        defaultOpen={defaultOpen}
        defaultTriggerId={defaultOpen ? ADD_PROVIDER_TRIGGER : undefined}
        onOpenChange={(next, details) => {
          if (!next && details.reason === 'escape-key' && search) {
            details.cancel()
            setSearch('')
            return
          }
          setIsOpen(next)
          if (!next) {
            onClose()
          }
        }}
        onOpenChangeComplete={(next) => !next && setSearch('')}
      >
        <PopoverContent
          side="left"
          align="start"
          padding="none"
          finalFocus={!choice}
        >
          <Command
            loop
            label="Providers"
            shouldFilter={false}
            value={value}
            onValueChange={setHighlighted}
          >
            <CommandInput
              autoFocus
              placeholder="Search providers"
              value={search}
              onValueChange={setSearch}
            />
            <CommandList className="max-h-112">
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
                        const reason = item.isAdded
                          ? 'Added'
                          : preset && unavailable[preset.id]
                        return (
                          <CommandItem
                            key={item.name}
                            ref={rowRef(item.name)}
                            value={item.name}
                            disabled={isDisabled(item)}
                            onSelect={() => {
                              setChoice(item.choice)
                              addProviderMenu.close()
                            }}
                          >
                            {item.icon}
                            <span className="min-w-0 truncate">
                              {item.name}
                            </span>
                            {preset && isPending && !item.isAdded && (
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
                    </CommandGroup>
                  )
                )
              })}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <Dialog {...popup} onOpenChange={(next) => !next && close()}>
        {shown && (
          <DialogContent finalFocus={finalFocus}>
            {shown.kind === 'agent' &&
              (shown.preset ? (
                <AddPresetStep preset={shown.preset} onAdded={close} />
              ) : (
                <AddAgentForm onAdded={close} />
              ))}
            {shown.kind !== 'agent' && (
              <AiKeyForm kind={shown.kind} onSaved={close} />
            )}
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}
