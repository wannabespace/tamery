import { AiChat02Icon, Search01Icon } from '@hugeicons/core-free-icons'
import type { AppMessagePart } from '@tamery/ai/message'
import { matchesSearch } from '@tamery/shared/utils'
import { IconEmpty } from '@tamery/ui/components/custom/icon-empty'
import {
  SidebarContent,
  SidebarGroupLabel,
  SidebarMenu,
} from '@tamery/ui/components/sidebar'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useParams } from '@tanstack/react-router'
import { differenceInCalendarDays } from 'date-fns'
import { Fragment, useState } from 'react'
import { useSubscription } from 'seitu/react'

import { useCollections } from '~/core/collections'
import { useConnectionContext } from '~/core/connection/route'
import { useNavigatorSearch } from '~/modules/navigator/keyboard'
import { NavigatorSearchField } from '~/modules/navigator/navigator-search-field'
import { getNavigatorStore } from '~/modules/navigator/stores'

import { chatDraftsValue, newChatIdsValue, unreadChatsValue } from '../stores'
import type { Chat } from '../sync'
import { chatTab } from '../tab'
import type { ChatRow, ChatStatus } from './chat-list-row'
import { ChatListRow } from './chat-list-row'
import { DeleteChatDialog } from './delete-chat-dialog'
import { RenameChatDialog } from './rename-chat-dialog'

const GROUPS = [
  'Pinned',
  'Today',
  'Yesterday',
  'Previous 7 days',
  'Previous 30 days',
  'Older',
] as const

type ChatGroup = (typeof GROUPS)[number]

const getGroup = (row: ChatRow): ChatGroup => {
  if (row.isPinned) {
    return 'Pinned'
  }
  const daysAgo = differenceInCalendarDays(new Date(), row.date)
  if (daysAgo <= 0) {
    return 'Today'
  }
  if (daysAgo === 1) {
    return 'Yesterday'
  }
  if (daysAgo <= 7) {
    return 'Previous 7 days'
  }
  return daysAgo <= 30 ? 'Previous 30 days' : 'Older'
}

const chatsMentioning = (
  search: string,
  rows: readonly { chatId: string; part: AppMessagePart }[]
) => {
  const needle = search.trim().toLowerCase()
  return new Map(
    rows.flatMap(({ chatId, part }) =>
      part.type === 'text' && matchesSearch(search, part.text)
        ? [
            [
              chatId,
              part.text.slice(
                Math.max(0, part.text.toLowerCase().indexOf(needle) - 20)
              ),
            ] as const,
          ]
        : []
    )
  )
}

export const ChatList = () => {
  const { connectionResource } = useConnectionContext()
  const {
    chatsCollection,
    chatsMessagesCollection,
    chatsMessagesPartsCollection,
  } = useCollections()
  const { data: chats, isLoading } = useLiveQuery({
    query: (q) =>
      q
        .from({ chats: chatsCollection })
        .where(({ chats: chat }) =>
          eq(chat.connectionResourceId, connectionResource.id)
        ),
  })
  const unread = useSubscription(unreadChatsValue)
  const getStatus = ({ id, waiting }: Chat): ChatStatus | undefined => {
    if (waiting) {
      return 'waiting'
    }
    return unread.includes(id) ? 'unread' : undefined
  }
  const { tabId } = useParams({ strict: false })
  const activeId = useSubscription(newChatIdsValue, {
    selector: () =>
      tabId ? chatTab.match(tabId, connectionResource.id)?.chatId : undefined,
  })
  const [search, setSearch] = useState('')
  const { data: transcriptText = [] } = useLiveQuery(
    (q) =>
      search.trim()
        ? q
            .from({ parts: chatsMessagesPartsCollection })
            .innerJoin(
              { messages: chatsMessagesCollection },
              ({ messages, parts }) => eq(parts.messageId, messages.id)
            )
            .select(({ messages, parts }) => ({
              chatId: messages.chatId,
              part: parts.part,
            }))
        : undefined,
    [search]
  )
  const [deleting, setDeleting] = useState<ChatRow | null>(null)
  const [renaming, setRenaming] = useState<ChatRow | null>(null)
  const drafts = useSubscription(chatDraftsValue)
  const mentioning = chatsMentioning(search, transcriptText)

  const rows: ChatRow[] = [
    ...Object.entries(drafts)
      .filter(
        ([id, draft]) =>
          draft.resourceId === connectionResource.id &&
          !chats.some((chat) => chat.id === id)
      )
      .map(([id, draft]) => ({
        date: new Date(draft.updatedAt),
        id,
        isDraft: true,
        isPinned: false,
        title: draft.text.trim().split('\n')[0] ?? '',
      })),
    ...chats
      .filter((chat) => !chat.parentChatId)
      .map((chat) => ({
        date: chat.lastMessageAt ?? chat.createdAt,
        id: chat.id,
        isDraft: false,
        isPinned: !!chat.pinnedAt,
        status: getStatus(chat),
        title: chat.title || 'New chat',
      })),
  ]
    .filter((row) => matchesSearch(search, row.title) || mentioning.has(row.id))
    .toSorted((a, b) => b.date.getTime() - a.date.getTime())
  const grouped = Object.groupBy(isLoading ? [] : rows, getGroup)
  const shown = GROUPS.flatMap((group) => grouped[group] ?? [])
  const {
    highlightedControlId,
    highlightedId,
    isSearchOpen,
    listId,
    searchProps,
  } = useNavigatorSearch({
    activeId,
    nodes: shown,
    onBack: () => getNavigatorStore(connectionResource.id).set('tables'),
    search,
  })

  return (
    <>
      <NavigatorSearchField
        open={isSearchOpen}
        placeholder="Search chats"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onClear={() => setSearch('')}
        {...searchProps}
      />
      <SidebarContent
        id={listId}
        className="scroll-fade min-h-0 flex-1 pb-2 pl-2"
      >
        {!isLoading &&
          shown.length === 0 &&
          (search ? (
            <IconEmpty
              variant="elevated"
              icon={Search01Icon}
              title="No matching chats"
              description="Try another word from the chat's title or messages."
            />
          ) : (
            <IconEmpty
              variant="elevated"
              icon={AiChat02Icon}
              title="No chats yet"
              description="Ask the AI about your data, change it, or compare it with another connection."
            />
          ))}
        <SidebarMenu data-mask>
          {GROUPS.map((group) =>
            grouped[group] ? (
              <Fragment key={group}>
                <SidebarGroupLabel className="mt-4 first:mt-0">
                  {group}
                </SidebarGroupLabel>
                {grouped[group].map((row) => (
                  <ChatListRow
                    key={row.id}
                    row={row}
                    search={search}
                    snippet={
                      matchesSearch(search, row.title)
                        ? null
                        : (mentioning.get(row.id) ?? null)
                    }
                    isActive={row.id === activeId}
                    isHighlighted={row.id === highlightedId}
                    controlId={
                      row.id === highlightedId
                        ? highlightedControlId
                        : undefined
                    }
                    onRename={() => setRenaming(row)}
                    onDelete={() => setDeleting(row)}
                  />
                ))}
              </Fragment>
            ) : null
          )}
        </SidebarMenu>
      </SidebarContent>
      <RenameChatDialog chat={renaming} onClose={() => setRenaming(null)} />
      <DeleteChatDialog
        chat={deleting}
        resourceId={connectionResource.id}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}
