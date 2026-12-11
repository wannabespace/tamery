import type { ChatDataParts } from '@tamery/ai/tools'
import { matchesSearch } from '@tamery/shared/utils'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { Array as Arr } from 'effect'
import { useId, useState } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { useCollections } from '~/core/collections'
import { lastOpenedResourcesStorageValue } from '~/core/connection/last-opened-resources'
import { useConnectionContext } from '~/core/connection/route'
import { resourceTablesAndSchemasQueryOptions } from '~/core/queries/tables/list'

import { chatTab } from '../tab'
import { useLocalSkills } from './local-skills'
import { mentionedIn } from './mention-label'
import {
  chatTriggerAt,
  collapseTrigger,
  getExpanded,
  isCollapseKey,
  replaceText,
  resourceTriggerAt,
  tokenEnd,
  triggerAt,
} from './mention-trigger'
import type { ChatCommand } from './slash-commands'
import { COMMANDS } from './slash-commands'

export type PromptMention =
  | {
      chat: ChatDataParts['chat']
      kind: 'chat'
      label: string
    }
  | {
      connection: ChatDataParts['connection']
      kind: 'connection'
      label: string
    }
  | {
      kind: 'skill'
      label: string
      skill: ChatDataParts['skill'] & { description: string | null }
    }
  | {
      kind: 'table'
      label: string
      table: Omit<ChatDataParts['table'], 'definition'>
    }

type MentionOf<K extends PromptMention['kind']> = Extract<
  PromptMention,
  { kind: K }
>

export type PromptSuggestion = { id: string } & (
  | { command: ChatCommand; kind: 'command'; label: string }
  | { kind: 'chat'; mention: MentionOf<'chat'> }
  | {
      connectionLabel: string | null
      expandable: boolean
      isResource: boolean
      kind: 'connection'
      mention: MentionOf<'connection'>
    }
  | { kind: 'skill'; mention: MentionOf<'skill'> }
  | { kind: 'table'; mention: MentionOf<'table'>; showsSchema: boolean }
)

interface ResourceRow {
  connectionId: string
  id: string
  label: string | null
  name: string
  resource: string | null
  type: ChatDataParts['connection']['type']
}

const MAX_SUGGESTIONS = 30
const MAX_CHAT_SUGGESTIONS = 3

const skillCommand = (name: string) => `skill:${name}`

const suggestionName = (suggestion: PromptSuggestion) => {
  switch (suggestion.kind) {
    case 'command': {
      return suggestion.command
    }
    case 'skill': {
      return skillCommand(suggestion.mention.skill.name)
    }
    case 'chat': {
      return suggestion.mention.chat.title
    }
    case 'table': {
      return suggestion.mention.table.table
    }
    default: {
      const { name, resource } = suggestion.mention.connection
      return (suggestion.isResource && resource) || name
    }
  }
}

const byMatch = (query: string, suggestions: PromptSuggestion[]) => {
  const needle = query.trim().toLowerCase()
  const rank = (suggestion: PromptSuggestion) => {
    const name = suggestionName(suggestion).toLowerCase()
    if (name.startsWith(needle)) {
      return 0
    }
    return name.includes(needle) ? 1 : 2
  }
  return suggestions.toSorted((a, b) => rank(a) - rank(b))
}

const skillMention = (
  skill: ReturnType<typeof useLocalSkills>[number]
): MentionOf<'skill'> => ({
  kind: 'skill',
  label: `/${skillCommand(skill.name)}`,
  skill: {
    description: skill.description,
    instructions: skill.instructions,
    name: skill.name,
    source: skill.source,
  },
})

const resourceSuggestion = (
  item: ResourceRow,
  siblings: number
): Extract<PromptSuggestion, { kind: 'connection' }> => ({
  connectionLabel: null,
  expandable: false,
  id: `connection:${item.id}`,
  isResource: false,
  kind: 'connection',
  mention: {
    connection: {
      connectionId: item.connectionId,
      name: item.name,
      resource: item.resource,
      type: item.type,
    },
    kind: 'connection',
    label:
      siblings > 1 && item.resource
        ? `@${item.name}/${item.resource}`
        : `@${item.name}`,
  },
})

export const usePromptMentions = ({
  commands = true,
  onCommand,
  setValue,
  textareaRef,
  value,
}: {
  commands?: boolean
  onCommand?: (command: ChatCommand) => void
  setValue: (value: string) => void
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
  value: string
}) => {
  const { connection, connectionResource } = useConnectionContext()
  const {
    chatsCollection,
    connectionsCollection,
    connectionsResourcesCollection,
  } = useCollections()
  const { data: chats } = useLiveQuery({
    query: (q) =>
      q
        .from({ chats: chatsCollection })
        .where(({ chats: chat }) =>
          eq(chat.connectionResourceId, connectionResource.id)
        )
        .orderBy(({ chats: chat }) => chat.updatedAt, 'desc'),
  })
  const { tabId } = useParams({ strict: false })
  const currentChatId =
    tabId && chatTab.match(tabId, connectionResource.id)?.chatId
  const { data: resources } = useLiveQuery({
    query: (q) =>
      q
        .from({ resources: connectionsResourcesCollection })
        .innerJoin(
          { connections: connectionsCollection },
          ({ resources: resource, connections }) =>
            eq(resource.connectionId, connections.id)
        )
        .where(({ connections }) =>
          eq(connections.workspaceId, connection.workspaceId)
        )
        .select(({ resources: resource, connections }) => ({
          connectionId: connections.id,
          id: resource.id,
          label: connections.label,
          name: connections.name,
          resource: resource.name,
          type: connections.type,
        })),
  })
  const skills = useLocalSkills(connection.id)
  const { data: catalog } = useQuery(
    resourceTablesAndSchemasQueryOptions({ connectionResource })
  )
  const [caret, setCaret] = useState(0)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const [highlighted, setHighlighted] = useState('')
  const [mentions, setMentions] = useState<PromptMention[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const lastOpened = useSubscription(lastOpenedResourcesStorageValue)
  const listId = useId()

  const tableMention = (schema: string, table: string): MentionOf<'table'> => ({
    kind: 'table',
    label: `@${table}`,
    table: {
      connectionId: connection.id,
      resource: connectionResource.name,
      schema,
      table,
    },
  })

  const chatMentions = chats.flatMap((chat) =>
    chat.title && !chat.parentChatId && chat.id !== currentChatId
      ? [
          {
            chat: { chatId: chat.id, title: chat.title },
            kind: 'chat' as const,
            label: `@${chat.title}`,
          },
        ]
      : []
  )
  const recency = (item: ResourceRow) => {
    const index = lastOpened.indexOf(item.id)
    return index === -1 ? Number.POSITIVE_INFINITY : index
  }
  const byConnection = Object.values(
    Arr.groupBy(
      resources
        .filter((item) => item.id !== connectionResource.id)
        .toSorted((a, b) => recency(a) - recency(b)),
      (item) => item.connectionId
    )
  )
  const isExpandable = ([
    { connectionId },
  ]: Arr.NonEmptyReadonlyArray<ResourceRow>) =>
    resources.filter((item) => item.connectionId === connectionId).length > 1
  const connectionMentions = byConnection.flatMap((group) =>
    group.map((item) => resourceSuggestion(item, group.length).mention)
  )
  const resourceTrigger =
    dismissed === value
      ? null
      : resourceTriggerAt(
          value,
          caret,
          byConnection.map((group) => ({
            name: group[0].name,
            resources: group.map(({ resource }) => resource),
          })),
          [...connectionMentions, ...mentions].map(({ label }) => label)
        )
  if (expandedId && !resourceTrigger) {
    setExpandedId(null)
  }
  const expanded = getExpanded(
    byConnection.filter(isExpandable),
    resourceTrigger,
    expandedId
  )
  const plainTrigger =
    dismissed === value
      ? null
      : (chatTriggerAt(
          value,
          caret,
          chatMentions.map(({ chat }) => chat.title),
          mentions.map(({ label }) => label)
        ) ?? triggerAt(value, caret))
  const trigger = expanded?.trigger ?? plainTrigger
  const query = trigger?.query ?? ''
  const known = (): PromptMention[] => [
    ...connectionMentions,
    ...(catalog?.schemas ?? []).flatMap((schema) =>
      schema.tables.map((table) => tableMention(schema.name, table.name))
    ),
    ...chatMentions,
    ...skills.map(skillMention),
  ]

  const listed = (): PromptSuggestion[] => {
    if (expanded) {
      return byMatch(
        query,
        expanded.groups.flatMap((group) =>
          group
            .filter((item) => matchesSearch(query, item.resource))
            .map((item) => ({
              ...resourceSuggestion(item, group.length),
              connectionLabel: expanded.groups.length > 1 ? item.label : null,
              isResource: true,
            }))
        )
      ).slice(0, MAX_SUGGESTIONS)
    }
    if (!plainTrigger) {
      return []
    }
    if (plainTrigger.char === '/') {
      return byMatch(query, [
        ...COMMANDS.filter(
          ([command, label]) => commands && matchesSearch(query, command, label)
        ).map(([command, label]): PromptSuggestion => ({
          command,
          id: `command:${command}`,
          kind: 'command',
          label,
        })),
        ...skills
          .filter((skill) =>
            matchesSearch(
              query,
              skillCommand(skill.name),
              skill.description ?? ''
            )
          )
          .map((skill): PromptSuggestion => ({
            id: `skill:${skill.path}`,
            kind: 'skill',
            mention: skillMention(skill),
          })),
      ])
    }
    const named = byMatch(query, [
      ...byConnection.flatMap((group): PromptSuggestion[] => {
        const latest = group.find((item) =>
          matchesSearch(query, item.name, item.resource)
        )
        return latest
          ? [
              {
                ...resourceSuggestion(latest, group.length),
                expandable: isExpandable(group),
              },
            ]
          : []
      }),
      ...(catalog?.schemas ?? []).flatMap((schema) =>
        schema.tables
          .filter((table) => matchesSearch(query, table.name))
          .map((table): PromptSuggestion => ({
            id: `table:${schema.name}.${table.name}`,
            kind: 'table',
            showsSchema: schema.name !== catalog?.defaultSchema,
            mention: tableMention(schema.name, table.name),
          }))
      ),
    ]).slice(0, MAX_SUGGESTIONS)
    if (!query) {
      return named
    }
    return [
      ...named,
      ...byMatch(
        query,
        chatMentions
          .filter((mention) => matchesSearch(query, mention.chat.title))
          .map((mention) => ({
            id: `chat:${mention.chat.chatId}`,
            kind: 'chat' as const,
            mention,
          }))
      ).slice(0, MAX_CHAT_SUGGESTIONS),
    ]
  }
  const suggestions = listed()

  const isOpen = !!expanded || (!!trigger && suggestions.length > 0)
  const active =
    suggestions.find(({ id }) => id === highlighted) ?? suggestions[0]

  const setText = (next: { caret: number; text: string }) => {
    setValue(next.text)
    setCaret(next.caret)
    requestAnimationFrame(() =>
      textareaRef.current?.setSelectionRange(next.caret, next.caret)
    )
  }

  const pick = (suggestion: PromptSuggestion) => {
    if (!trigger) {
      return
    }
    if (suggestion.kind === 'command') {
      onCommand?.(suggestion.command)
      return
    }
    const { label } = suggestion.mention
    setExpandedId(null)
    posthog.capture('ai_chat_mention', { kind: suggestion.kind })
    setMentions((current) => [
      ...current.filter((mention) => mention.label !== label),
      suggestion.mention,
    ])
    setText(
      replaceText(
        value,
        trigger.start,
        expanded ? tokenEnd(value, caret) : caret,
        `${label} `
      )
    )
  }

  const move = (delta: number) => {
    const index = active ? suggestions.indexOf(active) : 0
    const next =
      suggestions[(index + delta + suggestions.length) % suggestions.length]
    if (next) {
      setHighlighted(next.id)
    }
  }

  const expand = (suggestion: PromptSuggestion) => {
    if (suggestion.kind === 'connection' && trigger) {
      const { connectionId, name } = suggestion.mention.connection
      setExpandedId(connectionId)
      setText(replaceText(value, trigger.start, caret, `@${name}/`))
      setHighlighted(suggestion.id)
    }
  }

  const collapse = () => {
    if (expanded) {
      setExpandedId(null)
      setText(collapseTrigger(value, caret, expanded.trigger))
      setHighlighted(`connection:${expanded.groups[0][0].id}`)
    }
  }

  return {
    collapse,
    expand,
    expanded: expanded?.trigger.connection ?? null,
    highlighted: active?.id ?? '',
    isOpen,
    listId,
    onKeyDown: (event: React.KeyboardEvent) => {
      if (!isOpen || event.nativeEvent.isComposing) {
        return false
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        move(event.key === 'ArrowDown' ? 1 : -1)
      } else if (
        event.key === 'ArrowRight' &&
        active?.kind === 'connection' &&
        active.expandable
      ) {
        expand(active)
      } else if (
        expanded &&
        isCollapseKey(event.key, value, caret, expanded.trigger)
      ) {
        collapse()
      } else if (event.key === 'Enter' || event.key === 'Tab') {
        if (active) {
          pick(active)
        }
      } else if (event.key === 'Escape') {
        setDismissed(value)
      } else {
        return false
      }
      event.preventDefault()
      event.stopPropagation()
      return true
    },
    onSelect: (event: React.SyntheticEvent<HTMLTextAreaElement>) => {
      setCaret(event.currentTarget.selectionStart)
      setDismissed(null)
    },
    pick,
    reset: () => setMentions([]),
    sentMentions: () => {
      const all = [...mentions, ...known()]
      return all.filter(
        (mention, index) =>
          mentionedIn(value, mention.label) &&
          all.findIndex(({ label }) => label === mention.label) === index
      )
    },
    setHighlighted,
    suggestions,
    textareaRef,
  }
}
