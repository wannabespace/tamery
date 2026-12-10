import type { TelemetryOptions } from 'ai'
import { generateText } from 'ai'
import { Effect } from 'effect'

import type { ProviderError } from '../../errors'
import type { AppUIMessage, ChatCompaction } from '../../message'
import { section } from '../../prompt'
import { providerCall } from '../../provider-error'
import type { PayingKey } from '../models/own-key'
import { modelsFor } from '../models/own-key'
import { estimateTokens, toModelMessages } from './chat-step'

const SUMMARY_TOKENS = 4000

const SUMMARY_REQUEST = [
  'Summarize this conversation so another agent can carry it on without the transcript.',
  'Keep every fact it relied on: connections, tables and columns, the SQL that worked and what it returned (exact numbers and names), changes proposed, applied or declined, and what the user still wants.',
  'Drop chatter and failed attempts unless the reason they failed matters. Write in the language of the conversation, as dense plain text.',
].join('\n')

export const afterCompaction = (
  messages: AppUIMessage[],
  compaction: ChatCompaction | null
) => {
  if (!compaction) {
    return messages
  }
  const index = messages.findIndex(
    ({ id }) => id === compaction.throughMessageId
  )
  return index === -1 ? messages : messages.slice(index + 1)
}

// WARN(sync): Counts what the context meter shows: the provider's input tokens for the last answer, plus an estimate of what came after it.
export const needsCompaction = (
  messages: AppUIMessage[],
  compactAt: number
) => {
  const answered = messages.findLastIndex(
    ({ metadata, role }) => role === 'assistant' && !!metadata?.context
  )
  return (
    (messages[answered]?.metadata?.context ?? 0) +
      messages
        .slice(answered + 1)
        .reduce((sum, message) => sum + estimateTokens(message), 0) >
    compactAt
  )
}

export const compactMessages = (data: {
  messages: AppUIMessage[]
  previous?: string
  key: PayingKey
  signal: AbortSignal | null
  telemetry: TelemetryOptions
}): Effect.Effect<ChatCompaction | null, ProviderError> => {
  const last = data.messages.at(-1)
  if (!last) {
    return Effect.succeed(null)
  }
  return providerCall(async () => {
    const { text } = await generateText({
      abortSignal: data.signal ?? undefined,
      maxOutputTokens: SUMMARY_TOKENS,
      maxRetries: 0,
      messages: [
        ...(await toModelMessages(data.messages)),
        {
          content: data.previous
            ? `${section('EARLIER SUMMARY', data.previous)}\n${SUMMARY_REQUEST} Fold the earlier summary in.`
            : SUMMARY_REQUEST,
          role: 'user',
        },
      ],
      model: modelsFor(data.key).summary,
      telemetry: data.telemetry,
    })
    return { summary: text.trim(), throughMessageId: last.id }
  })
}
