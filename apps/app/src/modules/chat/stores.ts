import type { ChatEffort } from '@tamery/ai/models/settings'
import { AUTO_MODEL, chatEffort } from '@tamery/ai/models/settings'
import type { ChatTools } from '@tamery/ai/tools'
import { CHAT_MODEL_SORTS } from '@tamery/chat/model-sort'
import { omit } from '@tamery/shared/utils'
import type { FileUIPart } from 'ai'
import { Schema } from 'effect'
import { memoize } from 'memoza'
import { createStore } from 'seitu'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { CHAT_DRAFTS_KEY, CHAT_NEW_IDS_KEY } from '~/core/storage/keys'

import type { PromptMention } from './mentions/prompt-mentions'

export const chatModelValue = createWebStorageValue({
  defaultValue: AUTO_MODEL,
  key: 'chat-model',
  schema: z.string(),
  type: 'localStorage',
})

export type ApprovalMode = 'ask' | 'auto'

export const approvalModeValue = createWebStorageValue({
  defaultValue: 'ask' as ApprovalMode,
  key: 'chat-approval-mode',
  schema: z.enum(['ask', 'auto']),
  type: 'localStorage',
})

/** WARN(security): On desktop, Auto for files and commands lives in main and turns on only through its dialog; this copy follows it. */
export const setApprovalMode = async (next: ApprovalMode) => {
  const folders = window.electron?.folders
  const mode =
    folders && !(await folders.setAuto(next === 'auto')) ? 'ask' : next
  approvalModeValue.set(mode)
  return mode
}

export const syncApprovalMode = async () => {
  const auto = await window.electron?.folders.isAuto()
  if (auto !== undefined && auto !== (approvalModeValue.get() === 'auto')) {
    await setApprovalMode('ask')
  }
}

export const hasDecidedChangeValue = createWebStorageValue({
  defaultValue: false,
  key: 'chat-has-decided-change',
  schema: z.boolean(),
  type: 'localStorage',
})

export const recentChatModelsValue = createWebStorageValue({
  defaultValue: [],
  key: 'chat-recent-models',
  schema: z.array(z.string()),
  type: 'localStorage',
})

export const chatModelOptions = z.object({
  effort: z.custom<ChatEffort>(Schema.is(chatEffort)).optional(),
  fast: z.boolean().optional(),
})

export type ChatModelOptions = z.infer<typeof chatModelOptions>

export const chatModelSortValue = createWebStorageValue({
  defaultValue: CHAT_MODEL_SORTS[0],
  key: 'chat-model-sort',
  schema: z.enum(CHAT_MODEL_SORTS),
  type: 'localStorage',
})

export const chatProviderPinsValue = createWebStorageValue({
  defaultValue: {} as Record<string, string>,
  key: 'chat-provider-pins',
  schema: z.record(z.string(), z.string()),
  type: 'localStorage',
})

export const getPinnedProvider = <P extends { id: string }>(
  providers: readonly P[],
  chatId: string,
  pins = chatProviderPinsValue.get()
) => providers.find(({ id }) => id === pins[chatId])

export const chatModelOptionsValue = createWebStorageValue({
  defaultValue: {},
  key: 'chat-model-options',
  schema: z.record(z.string(), chatModelOptions),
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

export const modelPickerOpenStore = memoize((_chatId: string) =>
  createStore(false)
)

export const modelPickedStore = memoize((_chatId: string) => createStore(false))

export const composerFocusRequestStore = createStore(0)

export const skippedRunsStore = createStore<
  Record<string, 'queued' | 'running'>
>({})

export const setSkippedRun = (
  toolCallId: string,
  state: 'queued' | 'running' | null
) =>
  skippedRunsStore.set((runs) =>
    state ? { ...runs, [toolCallId]: state } : omit(runs, [toolCallId])
  )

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

export const chatFilesStore = memoize((_chatId: string) =>
  createStore<FileUIPart[]>([])
)

const pendingDrafts = new Map<
  string,
  { timer: ReturnType<typeof setTimeout>; write: () => void }
>()

export const chatDraftWrites = {
  cancel: (chatId: string) => {
    clearTimeout(pendingDrafts.get(chatId)?.timer)
    pendingDrafts.delete(chatId)
  },
  // WARN(race): Cancels first, or a pending write lands after the clear: a composer unmounting with its tab or remounting on a rename reads it back.
  clear: (chatId: string, resourceId: string) => {
    chatDraftWrites.cancel(chatId)
    setChatDraft(chatId, resourceId, '')
  },
  flush: (chatId: string) => {
    const pending = pendingDrafts.get(chatId)
    chatDraftWrites.cancel(chatId)
    pending?.write()
  },
  schedule: (chatId: string, resourceId: string, text: string) => {
    chatDraftWrites.cancel(chatId)
    pendingDrafts.set(chatId, {
      timer: setTimeout(() => chatDraftWrites.flush(chatId), 300),
      write: () => setChatDraft(chatId, resourceId, text),
    })
  },
}
