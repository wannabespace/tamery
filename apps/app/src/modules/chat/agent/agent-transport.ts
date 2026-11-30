import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { UIMessageChunk } from 'ai'

import { posthog } from '~/lib/posthog'

import { createAcpChunks } from './acp-chunks'

export const sendToAgent = ({
  abortSignal,
  agent,
  chatId,
  message,
}: {
  abortSignal: AbortSignal | undefined
  agent: { id: string; name: string }
  chatId: string
  message: AppUIMessage
}) => {
  const acp = window.electron?.acp
  if (!acp) {
    throw new Error(`${agent.name} runs only in the desktop app.`)
  }
  posthog.capture('acp_chat_prompt_sent')
  const chunks = createAcpChunks()
  let live = true
  let stopListening: (() => void) | null = null
  const stop = () => {
    if (live) {
      live = false
      stopListening?.()
      void acp.cancel(chatId)
    }
  }
  return new ReadableStream<UIMessageChunk>({
    cancel: stop,
    start: async (controller) => {
      const push = (list: UIMessageChunk[]) => {
        if (live) {
          for (const chunk of list) {
            controller.enqueue(chunk)
          }
        }
      }
      push([
        { messageMetadata: { agent, startedAt: Date.now() }, type: 'start' },
        { type: 'start-step' },
      ])
      stopListening = acp.onEvent((event) => {
        if (event.chatId === chatId) {
          push(chunks.map(event.event))
        }
      })
      abortSignal?.addEventListener('abort', stop, { once: true })
      try {
        await acp.prompt({
          agentId: agent.id,
          chatId,
          text: textFromMessage(message),
        })
        push([
          ...chunks.end(),
          { type: 'finish-step' },
          {
            messageMetadata: { agent, finishedAt: Date.now() },
            type: 'finish',
          },
        ])
        if (live) {
          controller.close()
        }
      } catch (error) {
        if (live) {
          controller.error(error)
        }
      } finally {
        live = false
        stopListening()
        abortSignal?.removeEventListener('abort', stop)
      }
    },
  })
}
