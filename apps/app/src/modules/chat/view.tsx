import { title } from '@tamery/shared/format/title'
import { Suspense, useEffect } from 'react'
import { useSubscription } from 'seitu/react'

import { history } from '~/core/auth/last-location'
import { getCollections } from '~/core/collections'
import { useTabContext } from '~/core/connection/route'
import { replaceTabId } from '~/core/tabs/actions'
import { tabPath } from '~/core/tabs/ids'
import type { TabView } from '~/core/tabs/types'

import { adoptStandIn, ComposerStandIn } from './composer-stand-in'
import { ChatConversation } from './conversation/chat-conversation'
import { chatActions } from './list/chat-actions'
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
  const chatTitle = session.title ?? 'New chat'
  useEffect(() => {
    if (isUnsentTab && hasMessages) {
      // WARN(race): Rename the tab before navigating, or the route adds its tab id as a new tab.
      replaceTabId(connectionResourceId, newChatTabId, chatTabId(chatId))
      history.replace(tabPath(connectionResourceId, chatTabId(chatId)))
    }
  }, [isUnsentTab, hasMessages, connectionResourceId, chatId])
  // WARN(engine): The route's head never hears a synced-in title, so the open chat names the window itself.
  useEffect(() => {
    document.title = title(chatTitle, connection.name, connectionResource.name)
  }, [chatTitle, connection.name, connectionResource.name])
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
        parentTitle={chatTitle}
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
          isUnsentTab && (
            <ComposerStandIn
              ref={adoptStandIn(
                chatId,
                chatDraftsValue.get()[chatId]?.text ?? ''
              )}
            />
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
  load: async () => {
    const { chatsMessagesCollection, chatsMessagesPartsCollection } =
      getCollections()
    await Promise.all([
      chatsMessagesCollection.preload(),
      chatsMessagesPartsCollection.preload(),
    ])
  },
  renameTitle: ({ chatId }, name) => {
    if (!getCollections().chatsCollection.has(chatId)) {
      return false
    }
    chatActions.rename(chatId, name)
    return true
  },
}
