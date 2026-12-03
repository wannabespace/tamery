import {
  completeQuery,
  diagnoseConnection,
  fixQuery,
  generateFilters,
  updateQuery,
} from '@tamery/ai/features'
import {
  isPublicEndpoint,
  PRIVATE_ENDPOINT_MESSAGE,
  verifyAiKey,
} from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { aiUsage as aiUsageTable } from '@tamery/db/schema'
import {
  AiEndpointRejected,
  AiKeyRefused,
  AiProvidersChanged,
  AiProvidersFull,
  AiProviderUnreachable,
  AiRequestFailed,
  PrivateAiEndpoint,
} from '@tamery/shared/errors/ai'
import { and, count, desc, eq, gte, lte, sql, sum } from 'drizzle-orm'
import { Effect } from 'effect'

import { withAbortSignal } from '~/lib/abort-signal'
import { AiProviders, AiUsage, Credits, Usage } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { AiAccess, CurrentSession, Payer, RequestInfo } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { providerFailed } from './provider-failed'
import { AiRpcs } from './rpcs'

const VISIBLE_CHARS = 4

const month = sql<string>`to_char(date_trunc('month', ${aiUsageTable.createdAt}), 'YYYY-MM')`

export const aiHandlers = AiRpcs.toLayer(
  Effect.gen(function* makeAiHandlers() {
    const aiProviders = yield* AiProviders
    const aiUsage = yield* AiUsage
    const background = yield* BackgroundWork
    const credits = yield* Credits
    const db = yield* Db
    const usage = yield* Usage

    return AiRpcs.of({
      AddAiProvider: (input) =>
        Effect.gen(function* add() {
          const { user } = yield* CurrentSession
          if (
            input.kind === 'endpoint' &&
            !(yield* isPublicEndpoint(input.baseUrl))
          ) {
            return yield* new PrivateAiEndpoint({
              message: PRIVATE_ENDPOINT_MESSAGE,
            })
          }
          if (input.kind !== 'agent') {
            yield* verifyAiKey(
              input.kind === 'endpoint'
                ? { ...input, provider: input.kind }
                : { key: input.key, provider: input.kind }
            ).pipe(
              Effect.catch((error) => {
                const status =
                  error._tag === 'ProviderRefused' ? error.status : null
                let failure:
                  | AiEndpointRejected
                  | AiKeyRefused
                  | AiProviderUnreachable = new AiProviderUnreachable()
                if (status === 401 || status === 403) {
                  failure = new AiKeyRefused()
                } else if (status && input.kind === 'endpoint') {
                  failure = new AiEndpointRejected()
                }
                return Effect.andThen(
                  logProviderError('ai provider verification', error),
                  Effect.fail(failure)
                )
              })
            )
          }
          const added = yield* aiProviders.add(user.id, {
            agentId: null,
            baseUrl: null,
            family: null,
            key: null,
            model: null,
            name: null,
            ...input,
          })
          if (!added) {
            return yield* new AiProvidersFull()
          }
        }),
      ListAiProviders: () =>
        Effect.gen(function* list() {
          const { user } = yield* CurrentSession
          const { subscription } = yield* AiAccess
          const [rows, tameryPays] = yield* Effect.all(
            [
              aiProviders.list(user.id),
              credits.canUseAi(user.id, subscription),
            ],
            { concurrency: 'unbounded' }
          )
          const tameryStatus = subscription
            ? ('limited' as const)
            : ('needs-plan' as const)
          return rows.map(({ key, ...row }) => ({
            ...row,
            end:
              row.kind !== 'endpoint' && key && key.length > VISIBLE_CHARS * 2
                ? key.slice(-VISIBLE_CHARS)
                : null,
            status:
              row.kind === 'tamery' && !tameryPays ? tameryStatus : row.status,
          }))
        }),
      RecordAgentFailure: (input) =>
        Effect.gen(function* recordAgentFailure() {
          const { user } = yield* CurrentSession
          const rows = yield* aiProviders.list(user.id)
          if (
            !rows.some(({ id, kind }) => id === input.id && kind === 'agent')
          ) {
            return
          }
          yield* aiProviders.recordStatus(
            user.id,
            input.id,
            input.status,
            new Date(Math.min(input.startedAt, Date.now()))
          )
        }),
      RemoveAiProvider: ({ id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          Effect.asVoid(aiProviders.remove(user.id, id))
        ),
      ReorderAiProviders: ({ ids }) =>
        Effect.gen(function* reorder() {
          const { user } = yield* CurrentSession
          if (!(yield* aiProviders.reorder(user.id, ids))) {
            return yield* new AiProvidersChanged()
          }
        }),
      SetAiProviderEnabled: ({ enabled, id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          Effect.asVoid(aiProviders.setEnabled(user.id, id, enabled))
        ),
      GetAiUsage: ({ from, to }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          db
            .select({
              calls: count(),
              cost: sum(aiUsageTable.cost).mapWith(Number),
              inputTokens: sum(aiUsageTable.inputTokens).mapWith(Number),
              month,
              outputTokens: sum(aiUsageTable.outputTokens).mapWith(Number),
              ownKey: aiUsageTable.ownKey,
            })
            .from(aiUsageTable)
            .where(
              and(
                eq(aiUsageTable.userId, user.id),
                from && gte(aiUsageTable.createdAt, from),
                to && lte(aiUsageTable.createdAt, to)
              )
            )
            .groupBy(month, aiUsageTable.ownKey)
            .orderBy(desc(month), aiUsageTable.ownKey)
        ),
      CompleteQuery: (input) =>
        Effect.gen(function* complete() {
          const { user } = yield* CurrentSession
          const { subscription } = yield* AiAccess
          const scope = {
            feature: AiFeature.CompleteQuery,
            ownKey: false,
            userId: user.id,
          }
          return yield* withAbortSignal((signal) =>
            usage.metered({ subscription, user }, 'complete', () =>
              completeQuery({
                connectionType: input.type,
                context: input.context,
                onUsage: (modelId, modelUsage, providerCost, at) =>
                  background.fork(
                    aiUsage.record(scope, modelId, modelUsage, providerCost, at)
                  ),
                prefix: input.prefix,
                signal,
                suffix: input.suffix,
              }).pipe(Effect.orDie)
            )
          ).pipe(
            providerFailed('query completion', () =>
              AiRequestFailed.of('complete')
            )
          )
        }),
      DiagnoseConnection: ({ error, ...settings }) =>
        Effect.gen(function* diagnose() {
          const { user } = yield* CurrentSession
          yield* rateLimit({
            key: `ai-diagnose-connection:${user.id}`,
            limit: 30,
            window: '1 hour',
          })
          const { isDesktop } = yield* RequestInfo
          return yield* withAbortSignal((signal) =>
            diagnoseConnection({
              error,
              settings: { ...settings, runtime: isDesktop ? 'desktop' : 'web' },
              signal,
              telemetry: aiUsage.telemetry({
                feature: AiFeature.DiagnoseConnection,
                ownKey: false,
                userId: user.id,
              }),
            }).pipe(Effect.orDie)
          ).pipe(
            providerFailed('connection diagnosis', () =>
              AiRequestFailed.of('diagnose')
            )
          )
        }),
      GenerateFilters: (input) =>
        Effect.gen(function* filters() {
          const { user } = yield* CurrentSession
          const { subscription } = yield* AiAccess
          return yield* withAbortSignal((signal) =>
            usage.metered({ subscription, user }, 'filters', (skipCount) =>
              generateFilters({
                context: input.context,
                prompt: input.prompt,
                signal,
                telemetry: aiUsage.telemetry({
                  feature: AiFeature.Filters,
                  ownKey: false,
                  userId: user.id,
                }),
              }).pipe(
                Effect.orDie,
                Effect.map((result) => {
                  if (
                    result.filters.length === 0 &&
                    Object.keys(result.orderBy).length === 0
                  ) {
                    skipCount()
                  }
                  return result
                })
              )
            )
          ).pipe(providerFailed('filters', () => AiRequestFailed.of('filters')))
        }),
      FixQuery: (input) =>
        Effect.gen(function* fix() {
          const { user } = yield* CurrentSession
          const payer = yield* Payer
          return yield* withAbortSignal((signal) =>
            fixQuery({
              connectionType: input.type,
              context: input.context,
              editor: input.editor,
              error: input.error,
              signal,
              query: input.query,
              telemetry: payer.telemetry(
                { feature: AiFeature.FixQuery, userId: user.id },
                () => payer.providers[0]
              ),
            }).pipe(Effect.orDie)
          ).pipe(providerFailed('query fix', () => AiRequestFailed.of('fix')))
        }),
      UpdateQuery: (input) =>
        Effect.gen(function* update() {
          const { user } = yield* CurrentSession
          const payer = yield* Payer
          return yield* withAbortSignal((signal) =>
            updateQuery({
              connectionType: input.type,
              context: input.context,
              editor: input.editor,
              images: input.images.map(
                ({ data, type }) =>
                  new File([Uint8Array.from(data)], 'image', { type })
              ),
              prompt: input.prompt,
              signal,
              query: input.query,
              telemetry: payer.telemetry(
                { feature: AiFeature.UpdateQuery, userId: user.id },
                () => payer.providers[0]
              ),
            }).pipe(Effect.orDie)
          ).pipe(
            providerFailed('query edit', () => AiRequestFailed.of('update'))
          )
        }),
    })
  })
)
