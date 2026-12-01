import type { ChatEffort, ChatModelPick } from '@tamery/ai/models/list'
import {
  AUTO_MODEL,
  chatEffort,
  chatModelPick,
  RENAMED_CHAT_MODELS,
} from '@tamery/ai/models/list'
import type { ChatTools } from '@tamery/ai/tools'
import type { FileUIPart } from 'ai'
import { Schema } from 'effect'
import { memoize } from 'memoza'
import { createStore } from 'seitu'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { CHAT_DRAFTS_KEY, CHAT_NEW_IDS_KEY } from '~/lib/constants'

import type { PromptMention } from './mentions/prompt-mentions'

export const chatModelValue = createWebStorageValue({
  defaultValue: AUTO_MODEL as ChatModelPick,
  key: 'chat-model',
  onValidationError: ({ value }) => RENAMED_CHAT_MODELS[String(value)],
  schema: chatModelPick,
  type: 'localStorage',
})

export type ApprovalMode = 'ask' | 'auto'

export const approvalModeValue = createWebStorageValue({
  defaultValue: 'ask' as ApprovalMode,
  key: 'chat-approval-mode',
  schema: z.enum(['ask', 'auto']),
  type: 'localStorage',
})

export const hasDecidedChangeValue = createWebStorageValue({
  defaultValue: false,
  key: 'chat-has-decided-change',
  schema: z.boolean(),
  type: 'localStorage',
})

export const recentChatModelsValue = createWebStorageValue({
  defaultValue: [],
  key: 'chat-recent-models',
  schema: z
    .array(z.string())
    .transform((ids) => [
      ...new Set(ids.map((id) => RENAMED_CHAT_MODELS[id] ?? id)),
    ]),
  type: 'localStorage',
})

const chatModelOptions = z.object({
  effort: z.custom<ChatEffort>(Schema.is(chatEffort)).optional(),
  fast: z.boolean().optional(),
})

export type ChatModelOptions = z.infer<typeof chatModelOptions>

export const chatModelOptionsValue = createWebStorageValue({
  defaultValue: {},
  key: 'chat-model-options',
  schema: z.record(z.string(), chatModelOptions).transform((all) => ({
    ...Object.fromEntries(
      Object.entries(all).flatMap(([id, options]) => {
        const renamed = RENAMED_CHAT_MODELS[id]
        return renamed ? [[renamed, options]] : []
      })
    ),
    ...all,
  })),
  type: 'localStorage',
})

export const unreadChatsValue = createWebStorageValue({
  defaultValue: [] as string[],
  key: 'chat-unread',
  schema: z.array(z.string()),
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
  schema: z.record(
    z.string(),
    z.object({
      resourceId: z.string(),
      text: z.string(),
      updatedAt: z.number(),
    })
  ),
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
  schema: z.record(z.string(), z.string()),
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
