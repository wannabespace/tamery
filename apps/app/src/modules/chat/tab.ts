import { AiChat02Icon } from '@hugeicons/core-free-icons'
import { SecureRandom } from 'effect/crypto'
import { memoize } from 'memoza'

import type { TabKind } from '~/core/tabs/types'

import { newChatIdsValue, setNewChatId } from './stores'

export interface ChatParams {
  chatId: string
}

export const newChatTabId = 'chat'

export const chatTabId = (chatId: string) => `chat:${chatId}`

const unsavedNewChatId = memoize((_resourceId: string) =>
  SecureRandom.uuidV7Unsafe()
)

const getNewChatId = (resourceId: string) =>
  newChatIdsValue.get()[resourceId] ?? unsavedNewChatId(resourceId)

export const chatTab: TabKind<ChatParams> = {
  icon: () => AiChat02Icon,
  match: (id, resourceId) => {
    if (id === newChatTabId) {
      return { chatId: getNewChatId(resourceId) }
    }
    const [kind, chatId, ...extra] = id.split(':')
    return kind === 'chat' && chatId && extra.length === 0 ? { chatId } : null
  },
  onActivate: (resourceId) => {
    if (!newChatIdsValue.get()[resourceId]) {
      setNewChatId(resourceId, getNewChatId(resourceId))
    }
  },
  title: () => 'New chat',
  type: 'chat',
}
