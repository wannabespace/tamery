import type { AiKey } from '@tamery/ai/models'
import { TAMERY_ACCOUNT } from '@tamery/ai/models'
import type { AiUsageScope } from '@tamery/ai/usage'
import { aiKeys } from '@tamery/db/schema'
import type { AiKeyProvider } from '@tamery/shared/ai-key'
import { and, asc, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

import { AiUsage } from './ai-usage'
import { Credits } from './credits'
import type { Subscription } from './subscription'

const enabledFor = (userId: string) =>
  and(eq(aiKeys.userId, userId), eq(aiKeys.enabled, true))

const ofProvider = (userId: string, provider: AiKeyProvider) =>
  and(eq(aiKeys.userId, userId), eq(aiKeys.provider, provider))

const getAiPayer = (aiUsage: AiUsage['Service'], keys: AiKey[]) => {
  const [key = TAMERY_ACCOUNT] = keys
  const scoped = (scope: Omit<AiUsageScope, 'ownKey'>) => ({
    ...scope,
    ownKey: keys.length > 0,
  })
  return {
    key,
    keys,
    recordJev:
      (scope: Omit<AiUsageScope, 'ownKey'>) =>
      (usage: Parameters<typeof aiUsage.recordPriced>[1]) =>
        aiUsage.recordPriced(scoped(scope), usage),
    telemetry: (scope: Omit<AiUsageScope, 'ownKey'>) =>
      aiUsage.telemetry(scoped(scope)),
  }
}

export type AiPayer = ReturnType<typeof getAiPayer>

const make = Effect.gen(function* makeAiKeys() {
  const db = yield* Db
  const credits = yield* Credits
  const aiUsage = yield* AiUsage

  return {
    enabled: (userId: string) =>
      db.use((query): Promise<AiKey[]> =>
        query
          .select({ key: aiKeys.key, provider: aiKeys.provider })
          .from(aiKeys)
          .where(enabledFor(userId))
          .orderBy(asc(aiKeys.createdAt))
      ),
    list: (userId: string) =>
      db.use((query) =>
        query
          .select({
            enabled: aiKeys.enabled,
            key: aiKeys.key,
            provider: aiKeys.provider,
          })
          .from(aiKeys)
          .where(eq(aiKeys.userId, userId))
          .orderBy(asc(aiKeys.createdAt))
      ),
    // WARN: Pays with the keys permissions were checked against, so a key turned off since never bills Tamery.
    payFor: Effect.fn(function* payFor(context: {
      aiKeys: AiKey[]
      subscription: Subscription
      user: { id: string }
    }) {
      if (context.aiKeys.length > 0) {
        return getAiPayer(aiUsage, context.aiKeys)
      }
      return (yield* credits.canUseAi(context.user.id, context.subscription))
        ? getAiPayer(aiUsage, [])
        : null
    }),
    remove: (userId: string, provider: AiKeyProvider) =>
      db.use((query) =>
        query.delete(aiKeys).where(ofProvider(userId, provider))
      ),
    set: (userId: string, { key, provider }: AiKey) =>
      db.use((query) =>
        query
          .insert(aiKeys)
          .values({ key, provider, userId })
          .onConflictDoUpdate({
            set: { key },
            target: [aiKeys.userId, aiKeys.provider],
          })
      ),
    setEnabled: (userId: string, provider: AiKeyProvider, enabled: boolean) =>
      db.use((query) =>
        query
          .update(aiKeys)
          .set({ enabled })
          .where(ofProvider(userId, provider))
      ),
  }
})

export class AiKeys extends Context.Service<
  AiKeys,
  Effect.Success<typeof make>
>()('billing/AiKeys') {
  static readonly layer = Layer.effect(this, make)
}
