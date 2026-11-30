import type { AppUIMessage, ChatAgent } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { UIMessageChunk } from 'ai'
import { toast } from 'sonner'

import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'

import { createAcpChunks } from './acp-chunks'

interface AgentTurn {
  agent: ChatAgent
  chatId: string
  connectionResourceId: string
}

export const saveAgentAnswer = (
  turn: AgentTurn & { messages: AppUIMessage[] }
): Promise<unknown> =>
  orpc.chats.saveAgentTurn.call(turn, { context: { silent: true } }).catch(() =>
    toast.error(`Tamery could not save ${turn.agent.name}’s answer.`, {
      action: { label: 'Retry', onClick: () => saveAgentAnswer(turn) },
      duration: Infinity,
    })
  )

export const sendToAgent = async ({
  abortSignal,
  fresh,
  message,
  ...turn
}: AgentTurn & {
  abortSignal: AbortSignal | undefined
  fresh: boolean
  message: AppUIMessage
}) => {
  const acp = window.electron?.acp
  if (!acp) {
    throw new Error(`${turn.agent.name} runs only in the desktop app.`)
  }
  await orpc.chats.saveAgentTurn.call({ ...turn, messages: [message] })
  posthog.capture('acp_chat_prompt_sent')
  const chunks = createAcpChunks()
  let live = true
  let stopListening: (() => void) | null = null
  const stop = () => {
    if (live) {
      live = false
      stopListening?.()
      void acp.cancel(turn.chatId)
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
        { messageMetadata: { startedAt: Date.now() }, type: 'start' },
        { type: 'start-step' },
      ])
      stopListening = acp.onEvent((event) => {
        if (event.chatId === turn.chatId) {
          push(chunks.map(event.event))
        }
      })
      abortSignal?.addEventListener('abort', stop, { once: true })
      try {
        await acp.prompt({
          agentId: turn.agent.id,
          chatId: turn.chatId,
          fresh,
          text: textFromMessage(message),
        })
        push([
          ...chunks.end(),
          { type: 'finish-step' },
          { messageMetadata: { finishedAt: Date.now() }, type: 'finish' },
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
