import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatDataParts } from '@tamery/ai/tools'
import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import type { DataUIPart } from 'ai'
import { Effect, Exit } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import { StatementRefused } from '~/core/agent/errors'
import { posthog } from '~/core/analytics/posthog'
import { getCollections } from '~/core/collections'
import { failureMessage, untilAborted } from '~/core/runtime/abort'

import { getJudgedVerdict } from '../approval/auto-approval'
import type { QueuedMessage } from '../stores'

export const sqlRuns = (message: AppUIMessage) =>
  message.parts.flatMap((part) => (part.type === 'data-sql' ? [part.data] : []))

export const getStatement = (text: string) =>
  text.startsWith('!') ? text.slice(1).trim() : null

export const runSql = Effect.fn(function* runSql({
  connectionResourceId,
  signal,
  skipped,
  statement,
}: {
  connectionResourceId: string
  signal: AbortSignal
  skipped?: QueuedMessage['skipped']
  statement: string
}) {
  const resource =
    getCollections().connectionsResourcesCollection.get(connectionResourceId)
  if (!resource) {
    return yield* Effect.fail(
      new ConnectionResourceNotFound({
        message: "This chat's database is no longer open.",
      })
    )
  }
  const target = skipped?.target ?? {
    connectionId: resource.connectionId,
    resource: resource.name,
  }
  const toolCallId = skipped?.toolCallId ?? null
  const verdict = toolCallId ? getJudgedVerdict(toolCallId) : undefined
  const result = yield* Effect.exit(
    Effect.raceFirst(
      Effect.gen(function* runStatement() {
        if (target.connectionId !== resource.connectionId) {
          return yield* Effect.fail(
            new StatementRefused({
              message: 'This chat can only run changes on its own connection.',
            })
          )
        }
        const write = yield* agentDatabase.prepareWrite({
          ...target,
          statement,
        })
        return { kind: write.kind, output: yield* write.run }
      }),
      untilAborted(signal)
    )
  )
  posthog.capture('ai_chat_sql_run', {
    kind: Exit.isSuccess(result) ? result.value.kind : null,
    probability: verdict?.judge === 'jev' ? verdict.probability : null,
    skipped_change: !!toolCallId,
    success: Exit.isSuccess(result),
  })
  const part: DataUIPart<ChatDataParts> = {
    data: {
      ...target,
      error: Exit.isFailure(result) ? failureMessage(result.cause) : null,
      output: Exit.isSuccess(result) ? result.value.output : null,
      statement,
      toolCallId,
    },
    type: 'data-sql',
  }
  return part
})
