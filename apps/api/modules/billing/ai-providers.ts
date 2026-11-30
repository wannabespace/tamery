import type { ChatProvider } from '@tamery/ai/models'
import { TAMERY_ACCOUNT } from '@tamery/ai/models'
import type { AiUsageScope } from '@tamery/ai/usage'
import { aiProviders } from '@tamery/db/schema'
import type { AiProviderStatus } from '@tamery/shared/ai-provider'
import {
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  TAMERY_CREDITS,
} from '@tamery/shared/ai-provider'
import { and, asc, eq, gte, ne, sql } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

import { AiUsage } from './ai-usage'
import { Credits } from './credits'
import type { Subscription } from './subscription'

export type EnabledAiProvider = Pick<
  typeof aiProviders.$inferSelect,
  | 'agentId'
  | 'baseUrl'
  | 'family'
  | 'id'
  | 'key'
  | 'kind'
  | 'model'
  | 'name'
  | 'status'
>

const TAMERY_ROW: EnabledAiProvider = {
  agentId: null,
  baseUrl: null,
  family: null,
  id: TAMERY_ACCOUNT,
  key: null,
  kind: 'tamery',
  model: null,
  name: null,
  status: null,
}

const ownedBy = (userId: string, id: string) =>
  and(eq(aiProviders.userId, userId), eq(aiProviders.id, id))

const getChatProvider = (row: EnabledAiProvider): ChatProvider | null => {
  const { id, status } = row
  if (row.kind === 'tamery') {
    return {
      id,
      key: TAMERY_ACCOUNT,
      kind: 'tamery',
      name: TAMERY_CREDITS,
      status,
    }
  }
  if (row.kind === 'endpoint') {
    return row.baseUrl && row.model
      ? {
          id,
          key: {
            baseUrl: row.baseUrl,
            key: row.key,
            model: row.model,
            provider: 'endpoint',
          },
          kind: 'endpoint',
          name: `${CUSTOM_ENDPOINT} (${row.model})`,
          status,
        }
      : null
  }
  if (row.kind === 'agent' || !row.key) {
    return null
  }
  return {
    id,
    key: { key: row.key, provider: row.kind },
    kind: row.kind,
    name: AI_KEY_PROVIDERS[row.kind],
    status,
  }
}

const isOwn = (provider: ChatProvider) => provider.key !== TAMERY_ACCOUNT

const nextPosition = (userId: string) =>
  sql`(select coalesce(max(${aiProviders.position}) + 1, 0) from ${aiProviders} where ${aiProviders.userId} = ${userId})`

const tameryPosition = (userId: string) =>
  sql`(select ${aiProviders.position} from ${aiProviders} where ${aiProviders.userId} = ${userId} and ${aiProviders.kind} = 'tamery')`

const getAiPayer = (
  aiUsage: AiUsage['Service'],
  providers: [ChatProvider, ...ChatProvider[]]
) => {
  const [first] = providers
  const scoped = (scope: Omit<AiUsageScope, 'ownKey'>, provider = first) => ({
    ...scope,
    ownKey: isOwn(provider),
  })
  return {
    key: first.key,
    keys: providers.flatMap(({ key }) =>
      key === TAMERY_ACCOUNT || key.provider === 'endpoint' ? [] : [key]
    ),
    providers,
    recordJev:
      (scope: Omit<AiUsageScope, 'ownKey'>, provider = first) =>
      (usage: Parameters<typeof aiUsage.recordPriced>[1]) =>
        aiUsage.recordPriced(scoped(scope, provider), usage),
    telemetry: (
      scope: Omit<AiUsageScope, 'ownKey'>,
      isOwnKey?: () => boolean
    ) => aiUsage.telemetry(scoped(scope), isOwnKey),
  }
}

export type AiPayer = ReturnType<typeof getAiPayer>

const make = Effect.gen(function* makeAiProviders() {
  const db = yield* Db
  const credits = yield* Credits
  const aiUsage = yield* AiUsage

  const ordered = (userId: string) =>
    db.use((query) =>
      query
        .select()
        .from(aiProviders)
        .where(eq(aiProviders.userId, userId))
        .orderBy(asc(aiProviders.position), asc(aiProviders.createdAt))
    )

  return {
    // WARN: A new provider goes just above Tamery credits, so credits stay the last resort until the user moves them.
    add: (userId: string, provider: Omit<EnabledAiProvider, 'id' | 'status'>) =>
      db.transaction(
        Effect.andThen(
          db.use((query) =>
            query
              .update(aiProviders)
              .set({ position: sql`${aiProviders.position} + 1` })
              .where(
                and(
                  eq(aiProviders.userId, userId),
                  gte(aiProviders.position, tameryPosition(userId))
                )
              )
          ),
          db.use((query) =>
            query
              .insert(aiProviders)
              .values({
                ...provider,
                position: sql`coalesce(${tameryPosition(userId)} - 1, ${nextPosition(userId)})`,
                userId,
              })
              .onConflictDoUpdate({
                set: {
                  baseUrl: provider.baseUrl,
                  enabled: true,
                  key: provider.key,
                  model: provider.model,
                  name: provider.name,
                  status: null,
                  statusAt: null,
                },
                target: [
                  aiProviders.userId,
                  aiProviders.kind,
                  aiProviders.agentId,
                ],
              })
          )
        )
      ),
    /** WARN: Enabled providers in the user's order; with no stored Tamery row, Tamery credits come last and on. */
    enabled: (userId: string) =>
      ordered(userId).pipe(
        Effect.map((rows): EnabledAiProvider[] => [
          ...rows.filter(({ enabled }) => enabled),
          ...(rows.some(({ kind }) => kind === 'tamery') ? [] : [TAMERY_ROW]),
        ])
      ),
    list: Effect.fn(function* list(userId: string) {
      yield* db.use((query) =>
        query
          .insert(aiProviders)
          .values({ kind: 'tamery', position: nextPosition(userId), userId })
          .onConflictDoNothing()
      )
      return yield* ordered(userId)
    }),
    // WARN: Pays with the providers permissions were checked against, so one turned off since never answers.
    payFor: Effect.fn(function* payFor(context: {
      aiProviders: EnabledAiProvider[] | null
      subscription: Subscription
      user: { id: string }
    }) {
      const rows = context.aiProviders ?? [TAMERY_ROW]
      const paysTamery =
        rows.some(({ kind }) => kind === 'tamery') &&
        (yield* credits.canUseAi(context.user.id, context.subscription))
      const providers = rows.flatMap((row) => {
        const provider =
          row.kind !== 'tamery' || paysTamery ? getChatProvider(row) : null
        return provider ? [provider] : []
      })
      const [first, ...rest] = providers
      return first ? getAiPayer(aiUsage, [first, ...rest]) : null
    }),
    remove: (userId: string, id: string) =>
      db.use((query) =>
        query
          .delete(aiProviders)
          .where(and(ownedBy(userId, id), ne(aiProviders.kind, 'tamery')))
      ),
    reorder: (userId: string, ids: readonly string[]) =>
      db.transaction(
        Effect.forEach(
          ids,
          (id, position) =>
            db.use((query) =>
              query
                .update(aiProviders)
                .set({ position })
                .where(ownedBy(userId, id))
            ),
          { discard: true }
        )
      ),
    setEnabled: (userId: string, id: string, enabled: boolean) =>
      db.use((query) =>
        query.update(aiProviders).set({ enabled }).where(ownedBy(userId, id))
      ),
    setStatus: (userId: string, id: string, status: AiProviderStatus | null) =>
      db.use((query) =>
        query
          .update(aiProviders)
          .set({ status, statusAt: status && new Date() })
          .where(ownedBy(userId, id))
      ),
  }
})

export class AiProviders extends Context.Service<
  AiProviders,
  Effect.Success<typeof make>
>()('billing/AiProviders') {
  static readonly layer = Layer.effect(this, make)
}
