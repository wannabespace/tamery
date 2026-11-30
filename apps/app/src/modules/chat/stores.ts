import type { ChatModelPick } from '@tamery/ai/models/list'
import { AUTO_MODEL, chatEffort, chatModelPick } from '@tamery/ai/models/list'
import type { ChatTools } from '@tamery/ai/tools'
import type { FileUIPart } from 'ai'
import { type } from 'arktype'
import { memoize } from 'memoza'
import { createStore } from 'seitu'
import { createWebStorageValue } from 'seitu/web'

import { CHAT_DRAFTS_KEY, CHAT_NEW_IDS_KEY } from '~/lib/constants'

import type { PromptMention } from './mentions/prompt-mentions'

export const chatModelValue = createWebStorageValue({
  defaultValue: AUTO_MODEL as ChatModelPick,
  key: 'chat-model',
  schema: chatModelPick,
  type: 'localStorage',
})

export const chatAgentValue = createWebStorageValue({
  defaultValue: null as string | null,
  key: 'chat-agent',
  schema: type('string | null'),
  type: 'localStorage',
})

export type ApprovalMode = 'ask' | 'auto'

export const approvalModeValue = createWebStorageValue({
  defaultValue: 'ask' as ApprovalMode,
  key: 'chat-approval-mode',
  schema: type("'ask' | 'auto'"),
  type: 'localStorage',
})

export const hasDecidedChangeValue = createWebStorageValue({
  defaultValue: false,
  key: 'chat-has-decided-change',
  schema: type('boolean'),
  type: 'localStorage',
})

export const recentChatModelsValue = createWebStorageValue({
  defaultValue: [],
  key: 'chat-recent-models',
  schema: type('string[]'),
  type: 'localStorage',
})

const chatModelOptions = type({
  'effort?': chatEffort,
  'fast?': 'boolean',
})

export type ChatModelOptions = typeof chatModelOptions.infer

export const chatModelOptionsValue = createWebStorageValue({
  defaultValue: {},
  key: 'chat-model-options',
  schema: type({ '[string]': chatModelOptions }),
  type: 'localStorage',
})

export const unreadChatsValue = createWebStorageValue({
  defaultValue: [] as string[],
  key: 'chat-unread',
  schema: type('string[]'),
  type: 'localStorage',
})

interface ChatDraft {
  resourceId: string
  text: string
  updatedAt: number
}

export const chatDraftsValue = createWebStorageValue({
  defaultValue: {} as Record<string, ChatDraft>,
  key: CHAT_DRAFTS_KEY,
  schema: type({
    '[string]': { resourceId: 'string', text: 'string', updatedAt: 'number' },
  }),
  type: 'localStorage',
})

export const setChatDraft = (
  chatId: string,
  resourceId: string,
  text: string
) =>
  chatDraftsValue.set((all) => {
    const { [chatId]: previous, ...drafts } = all
    if (previous?.text === text) {
      return all
    }
    return text.trim()
      ? { ...drafts, [chatId]: { resourceId, text, updatedAt: Date.now() } }
      : drafts
  })

export const newChatIdsValue = createWebStorageValue({
  defaultValue: {} as Record<string, string>,
  key: CHAT_NEW_IDS_KEY,
  schema: type({ '[string]': 'string' }),
  type: 'localStorage',
})

export const setNewChatId = (resourceId: string, chatId: string) =>
  newChatIdsValue.set((ids) => ({ ...ids, [resourceId]: chatId }))

export const modelPickerOpenStore = createStore(false)

export const composerFocusRequestStore = createStore(0)

export interface QueuedMessage {
  files: FileUIPart[]
  id: string
  mentions: PromptMention[]
  text: string
  skipped?: {
    target: Omit<ChatTools['execute']['input'], 'statement'>
    toolCallId: string
  }
}

export const chatQueueStore = memoize((_chatId: string) =>
  createStore<QueuedMessage[]>([])
)
