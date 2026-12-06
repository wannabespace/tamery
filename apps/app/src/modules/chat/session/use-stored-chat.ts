import { eq, useLiveQuery } from '@tanstack/react-db'

import { useCollections } from '~/core/collections'

export const useStoredChat = (chatId: string | null) => {
  const { chatsCollection } = useCollections()
  return useLiveQuery({
    query: (q) =>
      chatId === null
        ? null
        : q
            .from({ row: chatsCollection })
            .where(({ row }) => eq(row.id, chatId))
            .findOne(),
  }).data
}
