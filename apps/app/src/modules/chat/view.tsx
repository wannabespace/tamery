import { title } from '@tamery/shared/title'
import { Suspense, useEffect } from 'react'
import { useSubscription } from 'seitu/react'

import { getCollections } from '~/core/collections'
import { useTabContext } from '~/core/connection/route'
import { replaceTabId } from '~/core/tabs/actions'
import { tabPath } from '~/core/tabs/ids'
import type { TabView } from '~/core/tabs/types'
import { history } from '~/lib/last-location'

import { ChatSkeleton } from './chat-skeleton'
import { adoptStandIn, ComposerStandIn } from './composer-stand-in'
import { ChatConversation } from './conversation/chat-conversation'
import { renameChat } from './list/rename-chat'
import { startNewChat } from './open-chat'
import { useChatSession } from './session/use-chat-session'
import { chatDraftsValue, newChatIdsValue, unreadChatsValue } from './stores'
import { SubagentStrip } from './subagents/subagent-strip'
import { SubagentDrawer } from './subagents/subagent-view'
import {
  openSubagent,
  openSubagentStore,
  PARENT_CHAT,
} from './subagents/subagents-store'
import { useSubagents } from './subagents/use-subagents'
import type { ChatParams } from './tab'
import { chatTab, chatTabId, newChatTabId } from './tab'

const TabChat = ({
  chatId,
  connectionResourceId,
  isUnsentTab,
}: {
  chatId: string
  connectionResourceId: string
  isUnsentTab: boolean
}) => {
  const session = useChatSession({ chatId, connectionResourceId })
  const { connection, connectionResource } = useTabContext()
  const hasMessages = session.messages.length > 0
  useEffect(() => {
    if (isUnsentTab && hasMessages) {
      // oxlint-disable-next-line tamery/no-comments
      // Rename the tab before navigating: the route adds its tab id as a new tab when it is not listed yet.
      replaceTabId(connectionResourceId, newChatTabId, chatTabId(chatId))
      history.replace(tabPath(connectionResourceId, chatTabId(chatId)))
    }
  }, [isUnsentTab, hasMessages, connectionResourceId, chatId])
  // oxlint-disable-next-line tamery/no-comments
  // The route's head is computed before the chats sync in and never hears a new title, so the open chat names the window itself.
  useEffect(() => {
    document.title = title(
      session.title ?? 'New chat',
      connection.name,
      connectionResource.name
    )
  }, [session.title, connection.name, connectionResource.name])
  const isUnread = useSubscription(unreadChatsValue, {
    selector: (ids) => ids.includes(chatId),
  })
  useEffect(() => {
    if (isUnread) {
      unreadChatsValue.set((ids) => ids.filter((id) => id !== chatId))
    }
  }, [isUnread, chatId])
  const newChat = () => startNewChat(connectionResourceId)
  const subagents = useSubagents(chatId, session.messages)
  const openId = useSubscription(openSubagentStore(connectionResourceId))

  return (
    <>
      <ChatConversation
        beforeInput={<SubagentStrip subagents={subagents} />}
        isActive={openId === PARENT_CHAT}
        onNewChat={newChat}
        session={session}
      />
      <SubagentDrawer
        agent={subagents.find((agent) => agent.chatId === openId)}
        onClose={() => openSubagent(connectionResourceId, PARENT_CHAT)}
        parentTitle={session.title ?? 'New chat'}
      />
    </>
  )
}

const ChatTabContent = ({ id, params }: { id: string; params: ChatParams }) => {
  const { connectionResource } = useTabContext()
  const chatId = useSubscription(newChatIdsValue, {
    selector: () =>
      chatTab.match(id, connectionResource.id)?.chatId ?? params.chatId,
  })
  const isUnsentTab = id === newChatTabId

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <Suspense
        fallback={
          isUnsentTab ? (
            <ComposerStandIn
              ref={adoptStandIn(chatDraftsValue.get()[chatId]?.text ?? '')}
            />
          ) : (
            <ChatSkeleton />
          )
        }
      >
        <TabChat
          chatId={chatId}
          connectionResourceId={connectionResource.id}
          isUnsentTab={isUnsentTab}
          key={chatId}
        />
      </Suspense>
    </div>
  )
}

export const chatView: TabView<ChatParams> = {
  Content: ChatTabContent,
  renameTitle: ({ chatId }, name) => {
    if (!getCollections().chatsCollection.has(chatId)) {
      return false
    }
    renameChat(chatId, name)
    return true
  },
}
