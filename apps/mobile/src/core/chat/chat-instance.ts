import { isChatBlockError } from '@tamery/chat/access'
import type { ChatInstanceData } from '@tamery/chat/instance'
import { createChatInstance } from '@tamery/chat/instance'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'

import { runtime } from '../runtime'
import { autoApprove } from './auto-approval'
import { chatToolRuns } from './chat-tools'
import { refreshAi } from './queries'
import { modelPick } from './stores'

const instances = new Map<string, ReturnType<typeof createChatInstance>>()

export const getChatInstance = (data: ChatInstanceData) => {
  const existing = instances.get(data.chatId)
  if (existing) {
    return existing
  }
  const created = createChatInstance({
    autoApprove,
    data,
    host: {
      localTools: () => Promise.resolve(undefined),
      modelPick,
      onError: (error) => {
        if (isChatBlockError(error)) {
          void refreshAi()
        }
      },
      onFinish: () => {
        void refreshAi()
      },
      providerId: () => Effect.succeed(undefined),
      runtime,
    },
    toolRuns: chatToolRuns,
  })
  instances.set(data.chatId, created)
  return created
}

export const userMessage = (text: string) => ({
  id: SecureRandom.uuidV7Unsafe(),
  parts: [{ text, type: 'text' as const }],
  role: 'user' as const,
})
