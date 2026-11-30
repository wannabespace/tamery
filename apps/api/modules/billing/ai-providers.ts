import type { ChatProvider } from '@tamery/ai/models'
import { TAMERY_ACCOUNT } from '@tamery/ai/models'
import type { AiUsageScope } from '@tamery/ai/usage'
import { aiProviders, users } from '@tamery/db/schema'
import type { AiProviderStatus } from '@tamery/shared/ai-provider'
import {
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  TAMERY_CREDITS,
} from '@tamery/shared/ai-provider'
import type { PaidCallsBusy } from '@tamery/shared/errors/billing'
import {
  and,
  asc,
  eq,
  gte,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm'
import { Context, Effect, Exit, Layer } from 'effect'

import { Db } from '~/platform/db'

import { AiUsage } from './ai-usage'
import { Credits } from './credits'
import type { Subscription } from './subscription'

const COLUMNS = {
  agentId: aiProviders.agentId,
  baseUrl: aiProviders.baseUrl,
  enabled: aiProviders.enabled,
  family: aiProviders.family,
  id: aiProviders.id,
  key: aiProviders.key,
  kind: aiProviders.kind,
  model: aiProviders.model,
  name: aiProviders.name,
  status: aiProviders.status,
  statusAt: aiProviders.statusAt,
}

type AiProviderRow = Pick<typeof aiProviders.$inferSelect, keyof typeof COLUMNS>

export type EnabledAiProvider = Omit<AiProviderRow, 'enabled' | 'statusAt'>

/** WARN: Stands in for a user with no stored Tamery row, last and on; its id is not a UUID, and the first mutation naming it stores the row. */
const TAMERY_ROW: AiProviderRow = {
  agentId: null,
  baseUrl: null,
  enabled: true,
  family: null,
  id: TAMERY_ACCOUNT,
  key: null,
  kind: 'tamery',
  model: null,
  name: null,
  status: null,
  statusAt: null,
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

export const isTamery = (provider: ChatProvider) =>
  provider.key === TAMERY_ACCOUNT

/** WARN: An agent runs in the window only, before anything the server runs, so agents always lead the list. */
const agentsLead = (rows: { kind: string }[]) => {
  const firstOther = rows.findIndex(({ kind }) => kind !== 'agent')
  return (
    firstOther === -1 ||
    rows.slice(firstOther).every(({ kind }) => kind !== 'agent')
  )
}

const nextPosition = (userId: string) =>
  sql`(select coalesce(max(${aiProviders.position}) + 1, 0) from ${aiProviders} where ${aiProviders.userId} = ${userId})`

const getAiPayer = (
  aiUsage: AiUsage['Service'],
  credits: Credits['Service'],
  userId: string,
  providers: [ChatProvider, ...ChatProvider[]]
) => {
  const [first] = providers
  const scoped = (scope: Omit<AiUsageScope, 'ownKey'>, provider = first) => ({
    ...scope,
    ownKey: !isTamery(provider),
  })
  return {
    /** WARN: Tries the providers in the user's order, skipping one `attempt` maps to `null` (it cannot do the feature): Tamery only in a free paid slot, and a failure or a `null` answer goes on to the next. */
    answer: <A, E, R>(
      attempt: (provider: ChatProvider) => Effect.Effect<A | null, E, R> | null
    ) =>
      Effect.gen(function* answer() {
        let failure: Exit.Failure<A | null, E | PaidCallsBusy> | null = null
        for (const provider of providers) {
          const run = attempt(provider)
          if (!run) {
            continue
          }
          const exit = yield* Effect.exit(
            isTamery(provider) ? credits.inPaidSlot(userId, run) : run
          )
          if (Exit.isFailure(exit)) {
            failure = exit
          } else if (exit.value !== null) {
            return exit.value
          }
        }
        return failure ? yield* failure : null
      }),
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

  const rows = (userId: string) =>
    db
      .use((query) =>
        query
          .select(COLUMNS)
          .from(aiProviders)
          .where(eq(aiProviders.userId, userId))
          .orderBy(asc(aiProviders.position), asc(aiProviders.createdAt))
      )
      .pipe(
        Effect.map((stored) =>
          stored.some(({ kind }) => kind === 'tamery')
            ? stored
            : [...stored, TAMERY_ROW]
        )
      )

  const lockUser = (userId: string) =>
    db.use((query) =>
      query
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
    )

  const storeTamery = (userId: string, enabled: boolean) =>
    db
      .use((query) =>
        query
          .insert(aiProviders)
          .values({
            enabled,
            kind: 'tamery',
            position: nextPosition(userId),
            userId,
          })
          .onConflictDoUpdate({
            set: { enabled },
            target: [aiProviders.userId, aiProviders.kind, aiProviders.agentId],
          })
          .returning({ enabled: aiProviders.enabled, id: aiProviders.id })
      )
      .pipe(Effect.map(([row]) => row?.id ?? TAMERY_ACCOUNT))

  /** WARN: The one answer to whether Tamery credits can pay now: the list, the chat's models, the window's agent choice and every payer read it. */
  const tameryPays = (userId: string, subscription: Subscription) =>
    credits.canUseAi(userId, subscription)

  const payable = Effect.fn(function* payable(context: {
    aiProviders: EnabledAiProvider[] | null
    subscription: Subscription
    user: { id: string }
  }) {
    const enabled = context.aiProviders ?? [TAMERY_ROW]
    return enabled.some(({ kind }) => kind === 'tamery') &&
      !(yield* tameryPays(context.user.id, context.subscription))
      ? enabled.filter(({ kind }) => kind !== 'tamery')
      : enabled
  })

  return {
    /** WARN: An agent goes below the other agents and a key just above Tamery credits, so credits stay the last resort until the user moves them; replacing a stored provider keeps its place. */
    add: (userId: string, provider: Omit<EnabledAiProvider, 'id' | 'status'>) =>
      db.transaction(
        Effect.gen(function* add() {
          yield* lockUser(userId)
          const current = yield* rows(userId)
          const stored = current.find(
            (row) =>
              row.kind === provider.kind && row.agentId === provider.agentId
          )
          if (stored) {
            yield* db.use((query) =>
              query
                .update(aiProviders)
                .set({
                  baseUrl: provider.baseUrl,
                  enabled: true,
                  key: provider.key,
                  model: provider.model,
                  name: provider.name,
                  status: null,
                  statusAt: new Date(),
                })
                .where(ownedBy(userId, stored.id))
            )
            return
          }
          const below = current.find((row) =>
            provider.kind === 'agent'
              ? row.kind !== 'agent'
              : row.kind === 'tamery'
          )
          const position =
            below && below.id !== TAMERY_ACCOUNT
              ? sql`(select ${aiProviders.position} from ${aiProviders} where ${ownedBy(userId, below.id)})`
              : null
          if (position) {
            yield* db.use((query) =>
              query
                .update(aiProviders)
                .set({ position: sql`${aiProviders.position} + 1` })
                .where(
                  and(
                    eq(aiProviders.userId, userId),
                    gte(aiProviders.position, position)
                  )
                )
            )
          }
          yield* db.use((query) =>
            query.insert(aiProviders).values({
              ...provider,
              position: position ? sql`${position} - 1` : nextPosition(userId),
              userId,
            })
          )
        })
      ),
    /** WARN: Enabled providers in the user's order; with no stored Tamery row, Tamery credits come last and on. */
    enabled: (userId: string) =>
      rows(userId).pipe(
        Effect.map((all): EnabledAiProvider[] =>
          all.flatMap(({ enabled, statusAt: _statusAt, ...row }) =>
            enabled ? [row] : []
          )
        )
      ),
    list: rows,
    payable,
    // WARN: Pays with the providers permissions were checked against, so one turned off since never answers.
    payFor: Effect.fn(function* payFor(context: {
      aiProviders: EnabledAiProvider[] | null
      subscription: Subscription
      user: { id: string }
    }) {
      const providers = (yield* payable(context)).flatMap((row) => {
        const provider = getChatProvider(row)
        return provider ? [provider] : []
      })
      const [first, ...rest] = providers
      return first
        ? getAiPayer(aiUsage, credits, context.user.id, [first, ...rest])
        : null
    }),
    /** WARN: The outcome of a call started at `since`: never overwrites a status recorded after it (a newer call, a replaced key), and success clears only a set one. */
    recordStatus: (
      userId: string,
      id: string,
      status: AiProviderStatus | null,
      since: Date
    ) =>
      db.use((query) =>
        query
          .update(aiProviders)
          .set({ status, statusAt: new Date() })
          .where(
            and(
              ownedBy(userId, id),
              or(isNull(aiProviders.statusAt), lt(aiProviders.statusAt, since)),
              status ? undefined : isNotNull(aiProviders.status)
            )
          )
      ),
    remove: (userId: string, id: string) =>
      db.use((query) =>
        query
          .delete(aiProviders)
          .where(and(ownedBy(userId, id), ne(aiProviders.kind, 'tamery')))
      ),
    /** WARN: Takes the whole list in its new order and refuses (false) a stale or partial one, or one with an agent below another provider. */
    reorder: (userId: string, ids: readonly string[]) =>
      db.transaction(
        Effect.gen(function* reorder() {
          yield* lockUser(userId)
          const current = yield* rows(userId)
          const ordered = ids.flatMap(
            (id) => current.find((row) => row.id === id) ?? []
          )
          if (
            new Set(ids).size !== current.length ||
            ordered.length !== current.length ||
            !agentsLead(ordered)
          ) {
            return false
          }
          const tameryId = ids.includes(TAMERY_ACCOUNT)
            ? yield* storeTamery(userId, true)
            : TAMERY_ACCOUNT
          const stored = ids.map((id) =>
            id === TAMERY_ACCOUNT ? tameryId : id
          )
          yield* db.use((query) =>
            query
              .update(aiProviders)
              .set({
                position: sql`array_position(array[${sql.join(
                  stored.map((id) => sql`${id}::uuid`),
                  sql`, `
                )}], ${aiProviders.id}) - 1`,
              })
              .where(eq(aiProviders.userId, userId))
          )
          return true
        })
      ),
    setEnabled: (userId: string, id: string, enabled: boolean) =>
      id === TAMERY_ACCOUNT
        ? Effect.asVoid(storeTamery(userId, enabled))
        : db.use((query) =>
            query
              .update(aiProviders)
              .set({ enabled })
              .where(ownedBy(userId, id))
          ),
    tameryPays,
  }
})

export class AiProviders extends Context.Service<
  AiProviders,
  Effect.Success<typeof make>
>()('billing/AiProviders') {
  static readonly layer = Layer.effect(this, make)
}
