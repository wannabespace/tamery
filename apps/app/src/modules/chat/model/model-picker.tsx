import {
  AiBrain01Icon,
  ArrowDown01Icon,
  ArrowUpDownIcon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatModelTier } from '@tamery/ai/models/settings'
import { AUTO_MODEL, servesModel } from '@tamery/ai/models/settings'
import { matchesSearch } from '@tamery/shared/utils'
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@tamery/ui/components/command'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@tamery/ui/components/dropdown-menu'
import { AiProviderIcon } from '@tamery/ui/components/icons/ai-provider-icon'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@tamery/ui/components/popover'
import { useQuery } from '@tanstack/react-query'
import { Effect } from 'effect'
import { useEffect, useRef, useState } from 'react'
import { useSubscription } from 'seitu/react'

import {
  aiProvidersQueryOptions,
  getProviderChoices,
} from '~/core/user/ai-providers'
import { posthog } from '~/lib/posthog'
import { ActionItem, ListEmpty } from '~/modules/runner/components/popover-list'

import { useLocalAgentIds } from '../agent/agents'
import { chatActions } from '../list/chat-actions'
import type { ChatModelOptions, ChatModelSort } from '../stores'
import {
  chatModelOptionsValue,
  chatModelSortValue,
  chatModelValue,
  chatProviderPinsValue,
  getPinnedProvider,
  modelPickerOpenStore,
  recentChatModelsValue,
} from '../stores'
import { migrateStoredPicks, useChatModels } from './chat-models'
import { CONTROLS, EFFORT_LABELS, ModelOptions } from './model-options'
import { ModelPickerLabel } from './model-picker-label'

const RECENT_LIMIT = 4

const SORTS = {
  company: { description: 'Low cost first, then by company', label: 'Company' },
  price: { description: 'Cheapest first', label: 'Price' },
  flagship: { description: 'Strongest models first', label: 'Flagships' },
  newest: { description: 'Latest releases first', label: 'Newest' },
} satisfies Record<ChatModelSort, unknown>

const TIERS: Record<ChatModelTier, string> = {
  flagship: 'Flagships',
  balanced: 'Balanced',
  fast: 'Small and fast',
}

const matchesName = (value: string, search: string, keywords?: string[]) =>
  matchesSearch(search, [value, ...(keywords ?? [])].join(' ')) ? 1 : 0

const forget = (series: string) => {
  recentChatModelsValue.set((recent) =>
    recent.filter((other) => other !== series)
  )
  posthog.capture('ai_chat_recent_model_removed')
}

const choose = (pick: string) => {
  chatModelValue.set(pick)
  if (pick !== AUTO_MODEL) {
    recentChatModelsValue.set((recent) =>
      [pick, ...recent.filter((other) => other !== pick)].slice(0, RECENT_LIMIT)
    )
  }
}

const setOption = (series: string, option: ChatModelOptions) => {
  chatModelOptionsValue.set((all) => ({
    ...all,
    [series]: { ...all[series], ...option },
  }))
  choose(series)
  posthog.capture('ai_chat_model_option_changed', {
    option: Object.keys(option)[0],
  })
}

export const ModelPicker = ({ chatId }: { chatId: string }) => {
  const { data } = useChatModels()
  useEffect(() => {
    if (data) {
      Effect.runSync(migrateStoredPicks(data.models))
    }
  }, [data])
  const { data: providers = [] } = useQuery(aiProvidersQueryOptions)
  const localAgentIds = useLocalAgentIds(providers)
  const pinned = getPinnedProvider(
    providers,
    chatId,
    useSubscription(chatProviderPinsValue)
  )
  const picked = useSubscription(chatModelValue)
  const recentSeries = useSubscription(recentChatModelsValue)
  const allOptions = useSubscription(chatModelOptionsValue)
  const openStore = modelPickerOpenStore(chatId)
  const open = useSubscription(openStore)
  const sort = useSubscription(chatModelSortValue)
  const [search, setSearch] = useState('')
  const [highlighted, setHighlighted] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const optionsRef = useRef<HTMLDivElement>(null)
  const [activeRow, setActiveRow] = useState<HTMLElement | null>(null)
  const models =
    data?.models.filter(
      (model) => model.available && (!pinned || servesModel(pinned, model))
    ) ?? []
  const current = models.find(({ series }) => series === picked)
  const recent = recentSeries.flatMap(
    (series) => models.find((model) => model.series === series) ?? []
  )
  const recentRows = new Map(
    recent.map((model) => [`recent:${model.series}`, model])
  )
  const currentRow =
    current &&
    (recentSeries.includes(current.series)
      ? `recent:${current.series}`
      : current.series)
  const isUnavailable = !!data && picked !== AUTO_MODEL && !current
  const active = highlighted || currentRow || AUTO_MODEL
  const activeModel =
    recentRows.get(active) ?? models.find((model) => model.series === active)
  const cheap = models.filter((model) => model.cheap)
  const total = (model: (typeof models)[number]) =>
    model.price ? model.price.input + model.price.output : Infinity
  const sorted = {
    company: [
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
    ],
    flagship: Object.entries(TIERS).map(([tier, heading]) => ({
      heading,
      key: tier,
      list: models.filter((model) => model.tier === tier),
      showIcon: true,
    })),
    newest: [
      {
        heading: 'Newest first',
        key: 'newest',
        list: models.toSorted((a, b) => (b.created ?? 0) - (a.created ?? 0)),
        showIcon: true,
      },
    ],
    price: [
      {
        heading: 'Cheapest first',
        key: 'price',
        list: models.toSorted((a, b) => total(a) - total(b)),
        showIcon: true,
      },
    ],
  }
  const groups = sorted[sort].filter(({ list }) => list.length > 0)

  const optionsOf = (model: (typeof models)[number]) => {
    const stored = allOptions[model.series]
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
    openStore.set(next)
    if (!next) {
      setSearch('')
      setHighlighted('')
    }
  }

  const select = (pick: string) => {
    choose(pick)
    setOpen(false)
    posthog.capture('ai_chat_model_changed', { series: pick })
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
      {model.series === current?.series && (
        <span className="text-muted-foreground flex-1 truncate text-xs">
          {summary(model)}
        </span>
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
        <ModelPickerLabel
          isUnavailable={isUnavailable}
          model={current}
          pinned={pinned}
        />
        <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" padding="none" className="w-96">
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
              setHighlighted(
                neighbour ? `recent:${neighbour.series}` : AUTO_MODEL
              )
              forget(activeModel.series)
            }
          }}
        >
          <CommandInput
            ref={searchRef}
            placeholder="Search models"
            autoFocus
            value={search}
            onValueChange={setSearch}
            end={
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<InputGroupButton variant="ghost-muted" />}
                >
                  <HugeiconsIcon icon={ArrowUpDownIcon} strokeWidth={2} />
                  {SORTS[sort].label}
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="min-w-56"
                  finalFocus={searchRef}
                >
                  <DropdownMenuRadioGroup
                    value={sort}
                    onValueChange={(next: ChatModelSort) => {
                      chatModelSortValue.set(next)
                      posthog.capture('ai_chat_model_sort_changed', {
                        sort: next,
                      })
                    }}
                  >
                    <DropdownMenuLabel>Sort models</DropdownMenuLabel>
                    {Object.entries(SORTS).map(([value, option]) => (
                      <DropdownMenuRadioItem
                        key={value}
                        value={value}
                        closeOnClick
                      >
                        <span className="flex flex-col">
                          {option.label}
                          <span className="text-muted-foreground text-xs">
                            {option.description}
                          </span>
                        </span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            }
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
                    key={model.series}
                    ref={rowRef(`recent:${model.series}`)}
                    value={`recent:${model.series}`}
                    data-checked={model.series === current?.series}
                    onSelect={() => select(model.series)}
                    actions={[
                      {
                        icon: Cancel01Icon,
                        label: 'Remove from Recent',
                        onSelect: () => forget(model.series),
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
                    key={model.series}
                    ref={rowRef(model.series)}
                    value={model.series}
                    keywords={[model.name, model.provider]}
                    data-checked={model.series === current?.series}
                    onSelect={() => select(model.series)}
                  >
                    {showIcon && <AiProviderIcon provider={model.provider} />}
                    {modelRow(model)}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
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
                automatic={providers.find(({ id }) => id === activeModel.via)}
                choices={
                  localAgentIds === undefined
                    ? []
                    : getProviderChoices(
                        providers,
                        activeModel,
                        localAgentIds,
                        pinned
                      )
                }
                efforts={activeModel.efforts}
                options={optionsOf(activeModel)}
                pinned={pinned}
                price={activeModel.price}
                onPin={(provider) => {
                  Effect.runSync(chatActions.pinProvider(chatId, provider))
                  if (provider && activeModel.series !== picked) {
                    choose(activeModel.series)
                    posthog.capture('ai_chat_model_changed', {
                      series: activeModel.series,
                    })
                  }
                }}
                onChange={(option) => setOption(activeModel.series, option)}
                onLeave={() => searchRef.current?.focus()}
              />
            )}
          </PopoverContent>
        </Popover>
      </PopoverContent>
    </Popover>
  )
}
