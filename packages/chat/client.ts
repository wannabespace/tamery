import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { isToolUIPart } from 'ai'

import type { ChatApprovalHost } from './auto-approval'
import { createAutoApproval } from './auto-approval'
import type { UnreachableReason } from './claims'
import { createToolCallClaims } from './claims'
import type { ChatInstanceData, ChatInstanceHost } from './instance'
import { createChatInstance } from './instance'
import type { LocalChangesHost } from './local-changes'
import { createLocalChanges } from './local-changes'
import { createChatSession } from './session'
import type { ChatToolHost } from './tool-runs'
import { createChatToolRuns } from './tool-runs'

export type ChatHost<R> = ChatToolHost<R> &
  ChatApprovalHost<R> & {
    /** WARN(race): Unbounded unless set: a list row still subscribed to an evicted chat would miss its later turns. */
    cachedChats?: number
    instance: (data: ChatInstanceData) => Omit<ChatInstanceHost<R>, 'runtime'>
    runtime: ChatInstanceHost<R>['runtime']
    files: LocalChangesHost<R> | null
    unreachableReason: UnreachableReason
  }

const isIdle = (chat: Chat<AppUIMessage>) =>
  (chat.status === 'ready' || chat.status === 'error') &&
  !chat.lastMessage?.parts.some(
    (part) =>
      isToolUIPart(part) &&
      (part.state === 'input-streaming' || part.state === 'input-available')
  )

export const createChatClient = <R>(host: ChatHost<R>) => {
  const {
    decidedElsewhereStore,
    heldToolCallsStore,
    onHeldCall,
    toolCallClaims,
  } = createToolCallClaims({ unreachableReason: host.unreachableReason })
  const toolRuns = createChatToolRuns({ claims: toolCallClaims, host })
  const { autoApprovalsStore, autoApprove, getJudgedVerdict } =
    createAutoApproval({ claims: toolCallClaims, host, toolRuns })
  const localChanges = createLocalChanges({
    approvalMode: host.approvalMode,
    capture: host.capture,
    claims: toolCallClaims,
    files: host.files,
    toolRuns,
  })

  const instances = new Map<string, Chat<AppUIMessage>>()

  const evictIdle = (kept: Chat<AppUIMessage>) => {
    let excess = instances.size - (host.cachedChats ?? Infinity)
    for (const [chatId, chat] of instances) {
      if (excess <= 0) {
        return
      }
      if (chat !== kept && isIdle(chat)) {
        instances.delete(chatId)
        toolRuns.forget(chatId)
        excess -= 1
      }
    }
  }

  const getChatInstance = (data: ChatInstanceData) => {
    const existing = instances.get(data.chatId)
    if (existing) {
      instances.delete(data.chatId)
      instances.set(data.chatId, existing)
      return existing
    }
    const created = createChatInstance({
      autoApprove,
      autoApproveFile: localChanges.autoApprove,
      data,
      host: { ...host.instance(data), runtime: host.runtime },
      toolRuns,
    })
    instances.set(data.chatId, created)
    evictIdle(created)
    return created
  }

  const { useChatCore } = createChatSession({
    autoApprove,
    capture: host.capture,
    claims: toolCallClaims,
    getInstance: getChatInstance,
    heldToolCallsStore,
    runtime: host.runtime,
    toolRuns,
  })

  return {
    autoApprovalsStore,
    decidedElsewhereStore,
    localChanges,
    getChatInstance,
    getJudgedVerdict,
    heldToolCallsStore,
    onHeldCall,
    toolCallClaims,
    toolRuns,
    useChatCore,
  }
}
