import { mergeMessages, messagesFromPartRows } from '@tamery/ai/message'
import { useLiveQuery } from '@tanstack/react-db'
import { useQuery } from '@tanstack/react-query'

import { useCollections } from '~/core/collections'
import { rpc } from '~/lib/rpc'

import { getChatInstance } from '../session/chat-instance'
import { transcriptQuery } from '../session/transcript-query'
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
  const { data: rows } = useLiveQuery(transcriptQuery(collections, chat.id), [
    chat.id,
  ])
  const isLive = live === 'submitted' || live === 'streaming'
  const messages = mergeMessages(messagesFromPartRows(rows), instance.messages)
  const last = messages.at(-1)
  const input = { chatId: chat.id }
  const { data: runsElsewhere } = useQuery({
    ...rpc.ai.chatRunning.queryOptions({
      enabled: !isLive,
      input,
      refetchInterval: (query) => (query.state.data ? RUNNING_POLL_MS : false),
    }),
    queryKey: [...rpc.ai.chatRunning.key({ input }), last?.id],
  })
  return getChatStatus({
    errored: live === 'error',
    messages,
    running:
      isLive ||
      (runsElsewhere ?? (last?.role === 'user' && !last.metadata?.stopped)),
  })
}
