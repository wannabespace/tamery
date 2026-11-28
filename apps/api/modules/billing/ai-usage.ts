import { createAiUsage } from '@tamery/ai/usage'
import type { AiUsageRecord } from '@tamery/ai/usage'
import { db } from '@tamery/db'
import { chats, connections, connectionsResources } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { env } from '~/env'
import { runEffect } from '~/lib/effect'
import { sendEmail } from '~/lib/resend'

import { credits } from './credits'

const getWorkspaceIdFromChat = Effect.fn(function* getWorkspaceIdFromChat(
  chatId: string
) {
  const [row] = yield* Effect.promise(() =>
    db
      .select({ workspaceId: connections.workspaceId })
      .from(chats)
      .innerJoin(
        connectionsResources,
        eq(chats.connectionResourceId, connectionsResources.id)
      )
      .innerJoin(
        connections,
        eq(connectionsResources.connectionId, connections.id)
      )
      .where(eq(chats.id, chatId))
  )
  return row?.workspaceId ?? null
})

const alertNoCost = Effect.fn(function* alertNoCost(record: AiUsageRecord) {
  const text = JSON.stringify(record, null, 2)
  console.error(`AI usage of ${record.model} has no cost`, text)
  const to = env.ALERTS_EMAIL
  if (to) {
    yield* Effect.promise(() =>
      sendEmail({
        props: { service: 'AI usage', text },
        subject: `Alert from AI usage: ${record.model} has no cost`,
        template: 'Alert',
        to,
      })
    )
  }
})

const recordUsage = Effect.fn(function* recordUsage(record: AiUsageRecord) {
  if (
    !(record.ownKey || record.cost) &&
    record.inputTokens + record.outputTokens > 0
  ) {
    yield* alertNoCost(record)
  }
  yield* credits.settle({
    ...record,
    workspaceId: record.chatId
      ? yield* getWorkspaceIdFromChat(record.chatId)
      : null,
  })
})

export const aiUsage = createAiUsage((record) => runEffect(recordUsage(record)))
