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
import { chatTriggerAt, resourceTriggerAt, triggerAt } from './mention-trigger'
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
  const expandable = byConnection.filter((group) => group.length > 1)
  const trigger =
    dismissed === value
      ? null
      : (resourceTriggerAt(
          value,
          caret,
          expandable.map(([{ name }]) => name)
        ) ??
        chatTriggerAt(
          value,
          caret,
          chatMentions.map(({ chat }) => chat.title),
          mentions.map(({ label }) => label)
        ) ??
        triggerAt(value, caret))
  const query = trigger?.query ?? ''
  const known = (): PromptMention[] => [
    ...byConnection.flatMap((group) =>
      group.map((item) => resourceSuggestion(item, group.length).mention)
    ),
    ...(catalog?.schemas ?? []).flatMap((schema) =>
      schema.tables.map((table) => tableMention(schema.name, table.name))
    ),
    ...chatMentions,
    ...skills.map(skillMention),
  ]
  const expanded = trigger?.connection
    ? expandable.filter(([{ name }]) => name === trigger.connection).flat()
    : null

  const listed = (): PromptSuggestion[] => {
    if (!trigger) {
      return []
    }
    if (expanded) {
      return byMatch(
        query,
        expanded
          .filter((item) => matchesSearch(query, item.resource))
          .map((item) => ({
            ...resourceSuggestion(item, expanded.length),
            isResource: true,
          }))
      )
    }
    if (trigger.char === '/') {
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
                expandable: group.length > 1,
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

  const isOpen = !!trigger && suggestions.length > 0
  const active =
    suggestions.find(({ id }) => id === highlighted) ?? suggestions[0]

  const replaceTrigger = (text: string) => {
    if (!trigger) {
      return
    }
    const nextCaret = trigger.start + text.length
    setValue(`${value.slice(0, trigger.start)}${text}${value.slice(caret)}`)
    setCaret(nextCaret)
    requestAnimationFrame(() =>
      textareaRef.current?.setSelectionRange(nextCaret, nextCaret)
    )
  }

  const pick = (suggestion: PromptSuggestion) => {
    if (suggestion.kind === 'command') {
      onCommand?.(suggestion.command)
      return
    }
    const { label } = suggestion.mention
    posthog.capture('ai_chat_mention', { kind: suggestion.kind })
    setMentions((current) => [
      ...current.filter((mention) => mention.label !== label),
      suggestion.mention,
    ])
    replaceTrigger(`${label} `)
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
    if (suggestion.kind === 'connection') {
      replaceTrigger(`@${suggestion.mention.connection.name}/`)
      setHighlighted(suggestion.id)
    }
  }

  const collapse = () => {
    replaceTrigger('@')
    const row = expanded?.[0]
    if (row) {
      setHighlighted(`connection:${row.id}`)
    }
  }

  return {
    collapse,
    expand,
    expanded: trigger?.connection ?? null,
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
        (event.key === 'Escape' || (event.key === 'ArrowLeft' && !query))
      ) {
        collapse()
      } else if ((event.key === 'Enter' || event.key === 'Tab') && active) {
        pick(active)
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
