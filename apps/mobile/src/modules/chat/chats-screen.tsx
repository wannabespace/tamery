import { userMessage } from '@tamery/chat/user-message'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { SecureRandom } from 'effect/crypto'
import { router } from 'expo-router'

import { capture } from '~/core/chat/capture'
import { getChatInstance } from '~/core/chat/client'
import { getCollections } from '~/core/collections'
import { EmptyState } from '~/ui/empty-state'
import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'
import { GroupedList, ListSection } from '~/ui/list-section'
import { Skeleton } from '~/ui/skeleton'
import { space } from '~/ui/theme'

import { useWorkspaces } from '../workspace/use-workspaces'
import { Composer } from './composer'
import { useChatTargets } from './use-chat-targets'

const formatWhen = (date: Date) =>
  date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

const open = (chatId: string, resourceId: string) =>
  router.push({ params: { id: chatId, resourceId }, pathname: '/chat/[id]' })

export const ChatsScreen = () => {
  const {
    chatsCollection,
    connectionsCollection,
    connectionsResourcesCollection,
  } = getCollections()
  const { selected } = useChatTargets()
  const { active } = useWorkspaces()
  const { data: rows, isLoading } = useLiveQuery({
    query: (q) =>
      active
        ? q
            .from({ chat: chatsCollection })
            .innerJoin(
              { resource: connectionsResourcesCollection },
              ({ chat, resource }) => eq(chat.connectionResourceId, resource.id)
            )
            .innerJoin(
              { connection: connectionsCollection },
              ({ connection, resource }) =>
                eq(resource.connectionId, connection.id)
            )
            .where(({ connection }) => eq(connection.workspaceId, active.id))
            .orderBy(({ chat }) => chat.createdAt, 'desc')
        : null,
  })
  const history = (rows ?? []).flatMap(({ chat }) =>
    chat.parentChatId ? [] : [chat]
  )

  let empty = <Skeleton rows={4} />
  if (!isLoading) {
    empty = (
      <EmptyState
        description="Ask about your data in plain language. Tamery writes the query, runs it on this phone and shows the result."
        icon="sparkles"
        title="Ask your database"
      />
    )
  }

  return (
    <>
      <GroupedList
        empty={empty}
        header={
          <ListSection
            footer={
              selected
                ? undefined
                : 'Open a connection on your computer first, then it shows up here.'
            }
            title="New chats ask in"
          >
            <ListRow
              accessory={
                <Icon
                  name="chevron.up.chevron.down"
                  size={14}
                  tone="mutedForeground"
                />
              }
              disabled={!selected}
              onPress={() => router.push('/chat/target')}
              separated={false}
              subtitle={selected ? selected.engine : undefined}
              title={
                selected
                  ? [selected.connectionName, selected.resourceName]
                      .filter(Boolean)
                      .join(' · ')
                  : 'No database yet'
              }
            />
          </ListSection>
        }
        keyExtractor={({ id }) => id}
        paddingBottom={space(40)}
        renderRow={(chat, separated) => (
          <ListRow
            chevron
            onPress={() => open(chat.id, chat.connectionResourceId)}
            separated={separated}
            subtitle={formatWhen(chat.lastMessageAt ?? chat.createdAt)}
            title={chat.title || 'New chat'}
          />
        )}
        sections={
          history.length > 0
            ? [{ data: history, key: 'history', title: 'History' }]
            : []
        }
      />
      <Composer
        disabled={!selected}
        onSend={(text) => {
          if (!selected) {
            return
          }
          const chatId = SecureRandom.uuidV7Unsafe()
          capture('ai_chat_created')
          capture('ai_chat_message_sent', {
            attachments: 0,
            interrupted: false,
            queued: false,
          })
          void getChatInstance({
            chatId,
            connectionResourceId: selected.id,
          }).sendMessage(userMessage(text))
          open(chatId, selected.id)
        }}
        placeholder={selected ? 'Ask Tamery' : 'Pick a database first'}
      />
    </>
  )
}
