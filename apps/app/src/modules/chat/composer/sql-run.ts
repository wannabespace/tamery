import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatDataParts } from '@tamery/ai/tools'
import { toError } from '@tamery/shared/utils'
import type { DataUIPart } from 'ai'
import { Effect, Result } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import { getCollections } from '~/core/collections'
import { posthog } from '~/lib/posthog'

import { getJudgedVerdict } from '../approval/auto-approval'
import type { QueuedMessage } from '../stores'

export const sqlRuns = (message: AppUIMessage) =>
  message.parts.flatMap((part) => (part.type === 'data-sql' ? [part.data] : []))

export const getStatement = (text: string) =>
  text.startsWith('!') ? text.slice(1).trim() : null

export const runSql = async ({
  connectionResourceId,
  signal,
  skipped,
  statement,
}: {
  connectionResourceId: string
  signal: AbortSignal
  skipped?: QueuedMessage['skipped']
  statement: string
}): Promise<DataUIPart<ChatDataParts>> => {
  const resource =
    getCollections().connectionsResourcesCollection.get(connectionResourceId)
  if (!resource) {
    throw new Error("This chat's database is no longer open.")
  }
  const target = skipped?.target ?? {
    connectionId: resource.connectionId,
    resource: resource.name,
  }
  const toolCallId = skipped?.toolCallId ?? null
  const verdict = toolCallId ? getJudgedVerdict(toolCallId) : undefined
  const result = await Effect.runPromise(
    Effect.tryPromise(async () => {
      if (target.connectionId !== resource.connectionId) {
        throw new Error('This chat can only run changes on its own connection.')
      }
      const write = await agentDatabase.prepareWrite({ ...target, statement })
      return { kind: write.kind, output: await write.run(signal) }
    }).pipe(Effect.result)
  )
  posthog.capture('ai_chat_sql_run', {
    kind: Result.isSuccess(result) ? result.success.kind : null,
    probability: verdict?.judge === 'jev' ? verdict.probability : null,
    skipped_change: !!toolCallId,
    success: Result.isSuccess(result),
  })
  return {
    data: {
      ...target,
      error: Result.isFailure(result)
        ? toError(result.failure.cause).message
        : null,
      output: Result.isSuccess(result) ? result.success.output : null,
      statement,
      toolCallId,
    },
    type: 'data-sql',
  }
}
