import type { AppUIMessage } from '@tamery/ai/message'
import type { FileUIPart } from 'ai'
import { Effect, Exit } from 'effect'

import { agentDatabase } from '~/core/agent/database'

import type { PromptMention } from '../mentions/prompt-mentions'

export const mentionPart = Effect.fn(function* mentionPart(
  mention: PromptMention
) {
  if (mention.kind === 'connection') {
    return { data: mention.connection, type: 'data-connection' } as const
  }
  if (mention.kind === 'chat') {
    return { data: mention.chat, type: 'data-chat' } as const
  }
  if (mention.kind === 'skill') {
    const { description: _, ...skill } = mention.skill
    return { data: skill, type: 'data-skill' } as const
  }
  const described = yield* Effect.exit(
    agentDatabase.describeTable(mention.table)
  )
  const definition = Exit.isSuccess(described) ? described.value : null
  return {
    data: { ...mention.table, definition },
    type: 'data-table',
  } as const
})

export const messageParts = Effect.fn(function* messageParts(
  text: string,
  mentions: PromptMention[],
  files: FileUIPart[]
) {
  const parts: AppUIMessage['parts'] = [
    ...(text ? [{ text, type: 'text' as const }] : []),
    ...files,
    ...(yield* Effect.forEach(mentions, mentionPart, {
      concurrency: 'unbounded',
    })),
  ]
  return parts
})
