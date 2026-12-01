import {
  AiBrain01Icon,
  ArrowDown01Icon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatModelPick } from '@tamery/ai/models/list'
import { AUTO_MODEL } from '@tamery/ai/models/list'
import { matchesSearch } from '@tamery/shared/utils'
import { Badge } from '@tamery/ui/components/badge'
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@tamery/ui/components/command'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@tamery/ui/components/popover'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useRef, useState } from 'react'
import { useSubscription } from 'seitu/react'

import { usageQueryOptions } from '~/core/user/usage'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'
import { ActionItem, ListEmpty } from '~/modules/runner/components/popover-list'

import { agentsQuery } from '../agent/agents'
import type { ChatModelOptions } from '../stores'
import {
  chatModelOptionsValue,
  chatModelValue,
  modelPickerOpenStore,
  recentChatModelsValue,
} from '../stores'
import { CONTROLS, EFFORT_LABELS, ModelOptions } from './model-options'
import { ModelPickerLabel } from './model-picker-label'

const RECENT_LIMIT = 4

const matchesName = (value: string, search: string, keywords?: string[]) =>
  matchesSearch(search, [value, ...(keywords ?? [])].join(' ')) ? 1 : 0

const forget = (id: string) => {
  recentChatModelsValue.set((recent) => recent.filter((other) => other !== id))
  posthog.capture('ai_chat_recent_model_removed')
}

const choose = (id: ChatModelPick) => {
  chatModelValue.set(id)
  if (id !== AUTO_MODEL) {
    recentChatModelsValue.set((recent) =>
      [id, ...recent.filter((other) => other !== id)].slice(0, RECENT_LIMIT)
    )
  }
}

const setOption = (
  id: Exclude<ChatModelPick, typeof AUTO_MODEL>,
  option: ChatModelOptions
) => {
  chatModelOptionsValue.set((all) => ({
    ...all,
    [id]: { ...all[id], ...option },
  }))
  choose(id)
  posthog.capture('ai_chat_model_option_changed', {
    option: Object.keys(option)[0],
  })
}

export const ModelPicker = () => {
  const { data: agents = [] } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron,
  })
  const { data } = useQuery(
    orpc.ai.models.queryOptions({
      input: { agentIds: agents.map(({ id }) => id) },
      staleTime: Infinity,
    })
  )
  const { data: usage } = useQuery(usageQueryOptions)
  const freeChat = usage?.chat ?? null
  const picked = useSubscription(chatModelValue)
  const recentIds = useSubscription(recentChatModelsValue)
  const allOptions = useSubscription(chatModelOptionsValue)
  const open = useSubscription(modelPickerOpenStore)
  const [search, setSearch] = useState('')
  const [highlighted, setHighlighted] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const optionsRef = useRef<HTMLDivElement>(null)
  const [activeRow, setActiveRow] = useState<HTMLElement | null>(null)
  const models = data?.models ?? []
  const current = models.find((model) => model.id === picked)
  const recent = recentIds.flatMap(
    (id) => models.find((model) => model.id === id) ?? []
  )
  const recentRows = new Map(
    recent.map((model) => [`recent:${model.id}`, model])
  )
  const currentRow =
    current &&
    (recentIds.includes(current.id) ? `recent:${current.id}` : current.id)
  const isUnavailable = !!data && picked !== AUTO_MODEL && !current
  const active = highlighted || currentRow || AUTO_MODEL
  const activeModel =
    recentRows.get(active) ?? models.find((model) => model.id === active)
  const cheap = models.filter((model) => model.cheap)
  const groups = [
    { heading: 'Low cost', key: 'cheap', list: cheap, showIcon: true },
    ...[
      ...new Set(
        models.filter((model) => !model.cheap).map((model) => model.provider)
      ),
    ].map((provider) => ({
      heading: (
        <span className="flex items-center gap-1.5">
          <AiProviderIcon provider={provider} className="size-3.5" />
          {provider}
        </span>
      ),
      key: provider,
      list: models.filter(
        (model) => !model.cheap && model.provider === provider
      ),
      showIcon: false,
    })),
  ].filter(({ list }) => list.length > 0)

  const optionsOf = (model: (typeof models)[number]) => {
    const stored = allOptions[model.id]
    return {
      effort:
        model.efforts.find((effort) => effort === stored?.effort) ??
        model.defaultEffort,
      fast: stored?.fast ?? false,
    }
  }

  const summary = (model: (typeof models)[number]) => {
    const options = optionsOf(model)
    return [EFFORT_LABELS[options.effort], options.fast && 'Fast']
      .filter(Boolean)
      .join(' · ')
  }

  const setOpen = (next: boolean) => {
    modelPickerOpenStore.set(next)
    if (!next) {
      setSearch('')
      setHighlighted('')
    }
  }

  const select = (id: ChatModelPick) => {
    choose(id)
    setOpen(false)
    posthog.capture('ai_chat_model_changed', {
      free: !!models.find((model) => model.id === id)?.free,
      model: id,
    })
  }

  // WARN(engine): cmdk scrolls before a controlled value reaches the DOM, revealing the previous row; the row scrolls itself once highlighted.
  const showRow = (row: HTMLElement | null) => {
    setActiveRow(row)
    if (!row || row.matches(':hover')) {
      return
    }
    if (row.parentElement?.firstElementChild === row) {
      row
        .closest('[cmdk-group]')
        ?.querySelector('[cmdk-group-heading]')
        ?.scrollIntoView({ block: 'nearest' })
    }
    row.scrollIntoView({ block: 'nearest' })
  }

  const rowRef = (value: string) => (value === active ? showRow : undefined)

  const modelRow = (model: (typeof models)[number]) => (
    <>
      {model.name}
      {model.id === current?.id && (
        <span className="text-muted-foreground flex-1 truncate text-xs">
          {summary(model)}
        </span>
      )}
      {model.free && (
        <Badge size="sm" variant="secondary" className="ml-auto">
          Free
        </Badge>
      )}
    </>
  )

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (
          !next &&
          details.reason === 'escape-key' &&
          details.event.target instanceof Node &&
          optionsRef.current?.contains(details.event.target)
        ) {
          details.cancel()
          return
        }
        setOpen(next)
      }}
    >
      <PopoverTrigger
        render={
          <InputGroupButton
            variant="ghost-muted"
            className="min-w-0"
            disabled={!data}
          />
        }
      >
        <ModelPickerLabel isUnavailable={isUnavailable} model={current} />
        <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" padding="none" className="w-80">
        <Command
          loop
          filter={matchesName}
          value={active}
          onValueChange={setHighlighted}
          onKeyDown={(event) => {
            const caretAtEnd =
              !(event.target instanceof HTMLInputElement) ||
              event.target.selectionStart === event.target.value.length
            if (event.key === 'ArrowRight' && activeModel && caretAtEnd) {
              event.preventDefault()
              optionsRef.current?.querySelector<HTMLElement>(CONTROLS)?.focus()
            } else if (
              (event.key === 'Backspace' || event.key === 'Delete') &&
              !search &&
              activeModel &&
              recentRows.has(active)
            ) {
              event.preventDefault()
              const index = recent.indexOf(activeModel)
              const neighbour = recent[index + 1] ?? recent[index - 1]
              setHighlighted(neighbour ? `recent:${neighbour.id}` : AUTO_MODEL)
              forget(activeModel.id)
            }
          }}
        >
          <CommandInput
            ref={searchRef}
            placeholder="Search models"
            autoFocus
            value={search}
            onValueChange={setSearch}
          />
          <CommandList className="h-72">
            <ListEmpty icon={AiBrain01Icon}>No matching models</ListEmpty>
            <CommandGroup>
              <CommandItem
                ref={rowRef(AUTO_MODEL)}
                value={AUTO_MODEL}
                keywords={['Auto']}
                data-checked={picked === AUTO_MODEL}
                onSelect={() => select(AUTO_MODEL)}
              >
                Auto
                <span className="text-muted-foreground flex-1 truncate text-xs">
                  Picks a model for each message
                </span>
              </CommandItem>
            </CommandGroup>
            {!search && recent.length > 0 && (
              <CommandGroup heading="Recent">
                {recent.map((model) => (
                  <ActionItem
                    key={model.id}
                    ref={rowRef(`recent:${model.id}`)}
                    value={`recent:${model.id}`}
                    data-checked={model.id === current?.id}
                    onSelect={() => select(model.id)}
                    actions={[
                      {
                        icon: Cancel01Icon,
                        label: 'Remove from Recent',
                        onSelect: () => forget(model.id),
                      },
                    ]}
                  >
                    <AiProviderIcon provider={model.provider} />
                    {modelRow(model)}
                  </ActionItem>
                ))}
              </CommandGroup>
            )}
            {groups.map(({ heading, key, list, showIcon }) => (
              <CommandGroup key={key} heading={heading}>
                {list.map((model) => (
                  <CommandItem
                    key={model.id}
                    ref={rowRef(model.id)}
                    value={model.id}
                    keywords={[model.name, model.provider]}
                    data-checked={model.id === current?.id}
                    onSelect={() => select(model.id)}
                  >
                    {showIcon && <AiProviderIcon provider={model.provider} />}
                    {modelRow(model)}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
        {freeChat && (
          <p className="text-muted-foreground border-t px-3 py-2 text-xs">
            {freeChat.paused
              ? `Free replies are paused until ${format(freeChat.resetAt, 'HH:mm')}`
              : `${freeChat.max - freeChat.used} of ${freeChat.max} free replies left today, more at ${format(freeChat.resetAt, 'HH:mm')}`}
          </p>
        )}
        <Popover
          open={open && !!activeModel}
          onOpenChange={(next, details) => {
            if (next || details.reason !== 'escape-key') {
              return
            }
            if (
              details.event.target instanceof Node &&
              optionsRef.current?.contains(details.event.target)
            ) {
              searchRef.current?.focus()
            } else {
              setOpen(false)
            }
          }}
        >
          <PopoverContent
            side="right"
            align="start"
            alignOffset={-4}
            padding="none"
            className="w-64 in-data-anchor-hidden:hidden"
            anchor={activeRow}
            initialFocus={false}
            finalFocus={false}
          >
            {activeModel && (
              <ModelOptions
                ref={optionsRef}
                efforts={activeModel.efforts}
                options={optionsOf(activeModel)}
                onChange={(option) => setOption(activeModel.id, option)}
                onLeave={() => searchRef.current?.focus()}
              />
            )}
          </PopoverContent>
        </Popover>
      </PopoverContent>
    </Popover>
  )
}
