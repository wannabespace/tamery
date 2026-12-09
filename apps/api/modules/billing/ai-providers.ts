import type { AiKey, ChatProvider } from '@tamery/ai/server/models'
import { TAMERY_ACCOUNT } from '@tamery/ai/server/models'
import { aiProviders, users } from '@tamery/db/schema'
import type {
  AiProviderKind,
  AiProviderStatus,
} from '@tamery/shared/ai/provider'
import {
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  MAX_AI_PROVIDERS,
  TAMERY_CREDITS,
} from '@tamery/shared/ai/provider'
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
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

import { getAiPayer } from './ai-payer'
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

type StoredRow = Pick<typeof aiProviders.$inferSelect, keyof typeof COLUMNS>

type RowState = Omit<StoredRow, 'agentId' | 'kind' | 'name'>

export type AiProviderRow =
  | (RowState & { agentId: string; kind: 'agent'; name: string })
  | (RowState & {
      agentId: null
      kind: Exclude<AiProviderKind, 'agent'>
      name: string | null
    })

type NewAiProvider = Omit<StoredRow, 'enabled' | 'id' | 'status' | 'statusAt'>

const toRow = ({ agentId, kind, name, ...row }: StoredRow): AiProviderRow[] => {
  if (kind !== 'agent') {
    return [{ ...row, agentId: null, kind, name }]
  }
  return agentId && name ? [{ ...row, agentId, kind, name }] : []
}

/** WARN(contract): Never stored, so its id is no row's. */
const TAMERY_PROVIDER: ChatProvider = {
  id: TAMERY_ACCOUNT,
  key: TAMERY_ACCOUNT,
  kind: 'tamery',
  name: TAMERY_CREDITS,
  status: null,
}

const ownedBy = (userId: string, id: string) =>
  and(eq(aiProviders.userId, userId), eq(aiProviders.id, id))

export const getAiKey = (row: AiProviderRow): AiKey | null => {
  if (row.kind === 'endpoint') {
    return row.baseUrl && row.model
      ? {
          baseUrl: row.baseUrl,
          key: row.key,
          model: row.model,
          provider: 'endpoint',
        }
      : null
  }
  if (row.kind === 'agent' || row.kind === 'tamery' || !row.key) {
    return null
  }
  return { key: row.key, provider: row.kind }
}

const getChatProvider = (row: AiProviderRow): ChatProvider | null => {
  const { id, name, status } = row
  if (row.kind === 'tamery') {
    return { ...TAMERY_PROVIDER, id, status }
  }
  const key = getAiKey(row)
  if (!key) {
    return null
  }
  return {
    id,
    key,
    kind: key.provider,
    name:
      name ??
      (key.provider === 'endpoint'
        ? `${CUSTOM_ENDPOINT} (${key.model})`
        : AI_KEY_PROVIDERS[key.provider]),
    status,
  }
}

const nextPosition = (userId: string) =>
  sql`(select coalesce(max(${aiProviders.position}) + 1, 0) from ${aiProviders} where ${aiProviders.userId} = ${userId})`

const make = Effect.gen(function* makeAiProviders() {
  const db = yield* Db
  const credits = yield* Credits
  const aiUsage = yield* AiUsage

  const select = (userId: string) =>
    db
      .select(COLUMNS)
      .from(aiProviders)
      .where(eq(aiProviders.userId, userId))
      .orderBy(asc(aiProviders.position), asc(aiProviders.createdAt))

  const rows = Effect.fn(function* rows(userId: string) {
    const stored = yield* select(userId)
    if (stored.some(({ kind }) => kind === 'tamery')) {
      return stored.flatMap(toRow)
    }
    yield* db
      .insert(aiProviders)
      .values({ kind: 'tamery', position: nextPosition(userId), userId })
      .onConflictDoNothing()
    return (yield* select(userId)).flatMap(toRow)
  })

  const lockUser = (userId: string) =>
    db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for('update')

  const payable = Effect.fn(function* payable(context: {
    aiProviders: AiProviderRow[] | null
    subscription: Subscription
    user: { id: string }
  }) {
    const enabled = context.aiProviders ?? []
    return enabled.some(({ kind }) => kind === 'tamery') &&
      !(yield* credits.canUseAi(context.user.id, context.subscription))
      ? enabled.filter(({ kind }) => kind !== 'tamery')
      : enabled
  })

  return {
    add: (userId: string, provider: NewAiProvider) =>
      db.transaction(() =>
        Effect.gen(function* add() {
          yield* lockUser(userId)
          const current = yield* rows(userId)
          const stored = current.find(
            (row) => row.kind === 'agent' && row.agentId === provider.agentId
          )
          if (stored) {
            yield* db
              .update(aiProviders)
              .set({
                ...provider,
                enabled: true,
                status: null,
                statusAt: new Date(),
              })
              .where(ownedBy(userId, stored.id))
            return true
          }
          if (current.length >= MAX_AI_PROVIDERS) {
            return false
          }
          const below =
            provider.kind === 'agent'
              ? sql`(select min(${aiProviders.position}) from ${aiProviders} where ${and(eq(aiProviders.userId, userId), ne(aiProviders.kind, 'agent'))})`
              : sql`(select ${aiProviders.position} from ${aiProviders} where ${and(eq(aiProviders.userId, userId), eq(aiProviders.kind, 'tamery'))})`
          yield* db
            .update(aiProviders)
            .set({ position: sql`${aiProviders.position} + 1` })
            .where(
              and(
                eq(aiProviders.userId, userId),
                gte(aiProviders.position, below)
              )
            )
          yield* db
            .insert(aiProviders)
            .values({ ...provider, position: sql`${below} - 1`, userId })
          return true
        })
      ),
    enabled: (userId: string) =>
      rows(userId).pipe(
        Effect.map((all) => all.filter(({ enabled }) => enabled))
      ),
    list: rows,
    payable,
    // WARN(security): Pays with the providers permissions were checked against, so one turned off since never answers; a Tamery-only procedure (`aiProviders` null) pays with credits.
    payFor: Effect.fn(function* payFor(
      checked: {
        aiProviders: AiProviderRow[] | null
        subscription: Subscription
        user: { id: string }
      },
      pinnedId?: string
    ) {
      const context =
        pinnedId === undefined
          ? checked
          : {
              ...checked,
              aiProviders:
                checked.aiProviders?.filter(({ id }) => id === pinnedId) ?? [],
            }
      const tameryOnly = !context.aiProviders
      if (
        tameryOnly &&
        !(yield* credits.canUseAi(context.user.id, context.subscription))
      ) {
        return null
      }
      const [first, ...rest] = tameryOnly
        ? [TAMERY_PROVIDER]
        : (yield* payable(context)).flatMap((row) => getChatProvider(row) ?? [])
      return first
        ? getAiPayer(aiUsage, credits, context.user.id, [first, ...rest])
        : null
    }),
    /** WARN(race): The outcome of a call started at `since`; a success writes only to clear a set status, so an older call's failure may land after it. */
    recordStatus: (
      userId: string,
      id: string,
      status: AiProviderStatus | null,
      since: Date
    ) =>
      db
        .update(aiProviders)
        .set({ status, statusAt: new Date() })
        .where(
          and(
            ownedBy(userId, id),
            or(isNull(aiProviders.statusAt), lt(aiProviders.statusAt, since)),
            status ? undefined : isNotNull(aiProviders.status)
          )
        ),
    remove: (userId: string, id: string) =>
      db
        .delete(aiProviders)
        .where(and(ownedBy(userId, id), ne(aiProviders.kind, 'tamery'))),
    reorder: (userId: string, ids: readonly string[]) =>
      db.transaction(() =>
        Effect.gen(function* reorder() {
          yield* lockUser(userId)
          const current = yield* rows(userId)
          const ordered = ids.flatMap(
            (id) => current.find((row) => row.id === id) ?? []
          )
          if (
            new Set(ids).size !== current.length ||
            ordered.length !== current.length
          ) {
            return false
          }
          yield* db
            .update(aiProviders)
            .set({
              position: sql`array_position(array[${sql.join(
                ids.map((id) => sql`${id}::uuid`),
                sql`, `
              )}], ${aiProviders.id}) - 1`,
            })
            .where(eq(aiProviders.userId, userId))
          return true
        })
      ),
    setEnabled: (userId: string, id: string, enabled: boolean) =>
      db.update(aiProviders).set({ enabled }).where(ownedBy(userId, id)),
    update: (
      userId: string,
      id: string,
      values: Partial<Omit<NewAiProvider, 'agentId' | 'family' | 'kind'>> &
        Partial<Pick<StoredRow, 'enabled' | 'status' | 'statusAt'>>
    ) =>
      db
        .update(aiProviders)
        .set(values)
        .where(
          and(
            ownedBy(userId, id),
            ne(aiProviders.kind, 'agent'),
            ne(aiProviders.kind, 'tamery')
          )
        ),
  }
})

export class AiProviders extends Context.Service<
  AiProviders,
  Effect.Success<typeof make>
>()('billing/AiProviders') {
  static readonly layer = Layer.effect(this, make)
}
