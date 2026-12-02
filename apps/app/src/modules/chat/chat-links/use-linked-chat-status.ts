import { mergeMessages, messagesFromPartRows } from '@tamery/ai/message'
import { useLiveQuery } from '@tanstack/react-db'
import { useQuery } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import { useCollections } from '~/core/collections'
import { orpc } from '~/lib/orpc'

import { getChatInstance } from '../session/chat-instance'
import { transcriptQuery } from '../session/transcript-query'
import type { Chat } from '../sync'
import { getChatStatus } from './chat-status'

const RUNNING_POLL_MS = 5000

export const useLinkedChatStatus = (
  chat: Pick<Chat, 'connectionResourceId' | 'id'>
) => {
  const collections = useCollections()
  const instance = getChatInstance({
    chatId: chat.id,
    connectionResourceId: chat.connectionResourceId,
  })
  const live = useSyncExternalStore(
    instance['~registerStatusCallback'],
    () => instance.status
  )
  const { data: rows } = useLiveQuery(transcriptQuery(collections, chat.id), [
    chat.id,
  ])
  const isLive = live === 'submitted' || live === 'streaming'
  const messages = mergeMessages(messagesFromPartRows(rows), instance.messages)
  const last = messages.at(-1)
  const input = { chatId: chat.id }
  const { data: runsElsewhere } = useQuery(
    orpc.ai.chatRunning.queryOptions({
      enabled: !isLive,
      input,
      queryKey: [...orpc.ai.chatRunning.key({ input }), last?.id],
      refetchInterval: (query) => (query.state.data ? RUNNING_POLL_MS : false),
    })
  )
  return getChatStatus({
    errored: live === 'error',
    messages,
    running:
      isLive ||
      (runsElsewhere ?? (last?.role === 'user' && !last.metadata?.stopped)),
  })
}
