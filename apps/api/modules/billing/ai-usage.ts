import { createAiUsage } from '@tamery/ai/usage'
import type { AiUsageRecord } from '@tamery/ai/usage'
import { chats, connections, connectionsResources } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Emails } from '~/lib/resend'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'

import { Credits } from './credits'

const make = Effect.gen(function* makeAiUsage() {
  const db = yield* Db
  const credits = yield* Credits
  const emails = yield* Emails
  const { ALERTS_EMAIL } = yield* ApiConfig

  const alertNoCost = (record: AiUsageRecord) => {
    const text = JSON.stringify(record, null, 2)
    const to = ALERTS_EMAIL
    return Effect.logError(
      `AI usage of ${record.model} has no cost`,
      text
    ).pipe(
      Effect.andThen(
        to
          ? emails.send({
              props: { service: 'AI usage', text },
              subject: `Alert from AI usage: ${record.model} has no cost`,
              template: 'Alert',
              to,
            })
          : Effect.void
      )
    )
  }

  const getWorkspaceIdFromChat = (chatId: string) =>
    db
      .use((query) =>
        query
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
      .pipe(Effect.map(([row]) => row?.workspaceId ?? null))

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

  return yield* createAiUsage(recordUsage)
})

export class AiUsage extends Context.Service<
  AiUsage,
  Effect.Success<typeof make>
>()('billing/AiUsage') {
  static readonly layer = Layer.effect(this, make)
}
