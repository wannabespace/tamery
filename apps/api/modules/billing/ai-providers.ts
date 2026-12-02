import type { ChatProvider } from '@tamery/ai/models'
import { TAMERY_ACCOUNT } from '@tamery/ai/models'
import { aiProviders, users } from '@tamery/db/schema'
import type {
  AiProviderKind,
  AiProviderStatus,
} from '@tamery/shared/ai-provider'
import {
  AI_KEY_PROVIDERS,
  CUSTOM_ENDPOINT,
  MAX_AI_PROVIDERS,
  TAMERY_CREDITS,
} from '@tamery/shared/ai-provider'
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
      name: null
    })

export type NewAiProvider = Omit<
  StoredRow,
  'enabled' | 'id' | 'status' | 'statusAt'
>

const toRow = ({ agentId, kind, name, ...row }: StoredRow): AiProviderRow[] => {
  if (kind !== 'agent') {
    return [{ ...row, agentId: null, kind, name: null }]
  }
  return agentId && name ? [{ ...row, agentId, kind, name }] : []
}

/** WARN(contract): Pays for a Tamery-only procedure, which reads no providers; never stored, so its id is no row's. */
const TAMERY_PROVIDER: ChatProvider = {
  id: TAMERY_ACCOUNT,
  key: TAMERY_ACCOUNT,
  kind: 'tamery',
  name: TAMERY_CREDITS,
  status: null,
}

const ownedBy = (userId: string, id: string) =>
  and(eq(aiProviders.userId, userId), eq(aiProviders.id, id))

const getChatProvider = (row: AiProviderRow): ChatProvider | null => {
  const { id, status } = row
  if (row.kind === 'tamery') {
    return { ...TAMERY_PROVIDER, id, status }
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

/** WARN(contract): An agent runs in the window only, before anything the server runs, so agents always lead the list. */
const agentsLead = (rows: { kind: string }[]) => {
  const firstOther = rows.findIndex(({ kind }) => kind !== 'agent')
  return (
    firstOther === -1 ||
    rows.slice(firstOther).every(({ kind }) => kind !== 'agent')
  )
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

  /** WARN(contract): Stores the Tamery credits row, last and on, the first time a user's list is read, so every row has a UUID. */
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

  /** WARN(contract): The one answer to whether Tamery credits can pay now: the list, the chat's models, the window's agent choice and every payer read it. */
  const tameryPays = (userId: string, subscription: Subscription) =>
    credits.canUseAi(userId, subscription)

  const payable = Effect.fn(function* payable(context: {
    aiProviders: AiProviderRow[] | null
    subscription: Subscription
    user: { id: string }
  }) {
    const enabled = context.aiProviders ?? []
    return enabled.some(({ kind }) => kind === 'tamery') &&
      !(yield* tameryPays(context.user.id, context.subscription))
      ? enabled.filter(({ kind }) => kind !== 'tamery')
      : enabled
  })

  return {
    /** WARN(contract): An agent goes below other agents and a key just above Tamery credits, which stay last until moved; a replaced provider keeps its place. False on a full list. */
    add: (userId: string, provider: NewAiProvider) =>
      db.transaction(() =>
        Effect.gen(function* add() {
          yield* lockUser(userId)
          const current = yield* rows(userId)
          const stored = current.find(
            (row) =>
              row.kind === provider.kind && row.agentId === provider.agentId
          )
          if (stored) {
            yield* db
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
            return true
          }
          if (current.length >= MAX_AI_PROVIDERS) {
            return false
          }
          const below = current.find((row) =>
            provider.kind === 'agent'
              ? row.kind !== 'agent'
              : row.kind === 'tamery'
          )
          const position = below
            ? sql`(select ${aiProviders.position} from ${aiProviders} where ${ownedBy(userId, below.id)})`
            : null
          if (position) {
            yield* db
              .update(aiProviders)
              .set({ position: sql`${aiProviders.position} + 1` })
              .where(
                and(
                  eq(aiProviders.userId, userId),
                  gte(aiProviders.position, position)
                )
              )
          }
          yield* db.insert(aiProviders).values({
            ...provider,
            position: position ? sql`${position} - 1` : nextPosition(userId),
            userId,
          })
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
      // WARN(contract): A chat pinned to one provider never falls back to another, and a pin on one that is off or gone pays with nobody.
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
        !(yield* tameryPays(context.user.id, context.subscription))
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
    /** WARN(race): The outcome of a call started at `since`: never overwrites a status recorded after it (a newer call, a replaced key), and success clears only a set one. */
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
    /** WARN(race): Takes the whole list in its new order and refuses (false) a stale or partial one, or one with an agent below another provider. */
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
            ordered.length !== current.length ||
            !agentsLead(ordered)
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
    tameryPays,
  }
})

export class AiProviders extends Context.Service<
  AiProviders,
  Effect.Success<typeof make>
>()('billing/AiProviders') {
  static readonly layer = Layer.effect(this, make)
}
