import { mergeMessages, messagesFromPartRows } from '@tamery/ai/message'
import { transcriptQuery } from '@tamery/chat/transcript-query'
import { useLiveQuery } from '@tanstack/react-db'
import { useQuery } from '@tanstack/react-query'

import { rpc } from '~/core/api/rpc'
import { useCollections } from '~/core/collections'

import { getChatInstance } from '../session/chat-instance'
import type { Chat } from '../sync'
import { getChatStatus } from './chat-status'
import { useLiveStatus } from './use-live-status'

const RUNNING_POLL_MS = 5000

export const useLinkedChatStatus = (
  chat: Pick<Chat, 'connectionResourceId' | 'id'>
) => {
  const collections = useCollections()
  const instance = getChatInstance({
    chatId: chat.id,
    connectionResourceId: chat.connectionResourceId,
  })
  const live = useLiveStatus(instance)
  const { data: rows } = useLiveQuery({
    query: transcriptQuery(collections, chat.id),
  })
  const isLive = live === 'submitted' || live === 'streaming'
  const messages = mergeMessages(messagesFromPartRows(rows), instance.messages)
  const last = messages.at(-1)
  const input = { chatId: chat.id }
  const { data: runsElsewhere } = useQuery({
    ...rpc.IsChatRunning.queryOptions({
      enabled: !isLive,
      input,
      refetchInterval: (query) => (query.state.data ? RUNNING_POLL_MS : false),
    }),
    queryKey: [...rpc.IsChatRunning.key({ input }), last?.id],
  })
  return getChatStatus({
    errored: live === 'error',
    messages,
    running:
      isLive ||
      (runsElsewhere ?? (last?.role === 'user' && !last.metadata?.stopped)),
  })
}
