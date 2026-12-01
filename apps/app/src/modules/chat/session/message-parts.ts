import type { AppUIMessage } from '@tamery/ai/message'
import type { FileUIPart } from 'ai'
import { Exit } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import { runtime } from '~/lib/runtime'

import type { PromptMention } from '../mentions/prompt-mentions'

export const mentionPart = async (
  mention: PromptMention
): Promise<AppUIMessage['parts'][number]> => {
  if (mention.kind === 'connection') {
    return { data: mention.connection, type: 'data-connection' }
  }
  if (mention.kind === 'chat') {
    return { data: mention.chat, type: 'data-chat' }
  }
  if (mention.kind === 'skill') {
    const { description: _, ...skill } = mention.skill
    return { data: skill, type: 'data-skill' }
  }
  const described = await runtime.runPromiseExit(
    agentDatabase.describeTable(mention.table)
  )
  const definition = Exit.isSuccess(described) ? described.value : null
  return {
    data: { ...mention.table, definition },
    type: 'data-table',
  }
}

export const messageParts = async (
  text: string,
  mentions: PromptMention[],
  files: FileUIPart[]
): Promise<AppUIMessage['parts']> => [
  ...(text ? [{ text, type: 'text' as const }] : []),
  ...files,
  ...(await Promise.all(mentions.map(mentionPart))),
]
