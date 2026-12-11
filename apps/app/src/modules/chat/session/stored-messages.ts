import { getStoredMessages as getStored } from '@tamery/chat/stored-messages'

import { getCollections } from '~/core/collections'

export const getStoredMessages = (chatId: string) =>
  getStored(getCollections(), chatId)
