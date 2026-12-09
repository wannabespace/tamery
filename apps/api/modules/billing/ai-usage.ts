import { createAiUsage } from '@tamery/ai/usage'
import type { AiUsageRecord } from '@tamery/ai/usage'
import { chats, connections, connectionsResources } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'
import { Emails } from '~/platform/emails'

import { Credits } from './credits'

const make = Effect.gen(function* makeAiUsage() {
  const db = yield* Db
  const credits = yield* Credits
  const emails = yield* Emails

  const getWorkspaceIdFromChat = (chatId: string) =>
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
      .pipe(Effect.map(([row]) => row?.workspaceId ?? null))

  const recordUsage = Effect.fn(function* recordUsage(record: AiUsageRecord) {
    yield* credits.settle({
      ...record,
      workspaceId: record.chatId
        ? yield* getWorkspaceIdFromChat(record.chatId)
        : null,
    })
    if (
      !(record.ownKey || record.cost) &&
      record.inputTokens + record.outputTokens > 0
    ) {
      const text = JSON.stringify(record, null, 2)
      yield* Effect.logError(`AI usage of ${record.model} has no cost`, text)
      yield* emails.alert({
        service: 'AI usage',
        subject: `${record.model} has no cost`,
        text,
      })
    }
  })

  return yield* createAiUsage(recordUsage)
})

export class AiUsage extends Context.Service<
  AiUsage,
  Effect.Success<typeof make>
>()('billing/AiUsage') {
  static readonly layer = Layer.effect(this, make)
}
