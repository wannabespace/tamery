import { Diagnosis } from '@tamery/ai/features/diagnosis'
import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import {
  AGENT_FAMILY_NAMES,
  AI_KEY_PROVIDERS,
  AI_PROVIDER_STATUSES,
  MAX_AI_PROVIDERS,
} from '@tamery/shared/ai-provider'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import {
  AiEndpointRejected,
  AiKeyRefused,
  AiProvidersChanged,
  AiProvidersFull,
  AiProviderUnreachable,
  AiRequestFailed,
  PrivateAiEndpoint,
} from '@tamery/shared/errors/ai'
import {
  AiBudgetSpent,
  PaidCallsBusy,
  WeeklyLimitReached,
} from '@tamery/shared/errors/billing'
import { TooManyRequests } from '@tamery/shared/errors/http'
import { FILTER_OPERATORS } from '@tamery/shared/filters'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { objectEntries } from '@tamery/shared/utils'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import {
  Auth,
  PaidAi,
  Permissions,
  RateLimit,
  RequestLog,
  RequiredPermission,
} from '../../rpc/middleware'

const text = (max: number) =>
  Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(max))

const ProviderId = Schema.String.check(Schema.isUUID(7))

const limited = (max: number) => Schema.String.check(Schema.isMaxLength(max))

// WARN(security): The client redacts too, but no client may send a secret on to the model provider.
const redacted = (length: number) =>
  Schema.String.pipe(
    Schema.decodeTo(
      Schema.String,
      SchemaTransformation.transform({
        decode: (value) => redactSecrets(value).slice(0, length),
        encode: (value) => value,
      })
    )
  )

export const AiProvidersAddPayload = Schema.Union([
  Schema.Struct({
    key: text(500),
    kind: Schema.Literals(
      objectEntries(AI_KEY_PROVIDERS).map(([provider]) => provider)
    ),
  }),
  Schema.Struct({
    baseUrl: text(500),
    key: Schema.NullOr(text(500)),
    kind: Schema.Literal('endpoint'),
    model: text(200),
  }),
  Schema.Struct({
    agentId: Schema.String.check(Schema.isUUID(7)),
    family: Schema.NullOr(Schema.Literals(AGENT_FAMILY_NAMES)),
    kind: Schema.Literal('agent'),
    name: text(200),
  }),
])

export const AiProvidersIdPayload = Schema.Struct({ id: ProviderId })

export const AiProvidersRecordAgentFailurePayload = Schema.Struct({
  id: ProviderId,
  startedAt: Schema.Finite,
  status: Schema.Literals(AI_PROVIDER_STATUSES),
})

export const AiProvidersReorderPayload = Schema.Struct({
  ids: Schema.Array(ProviderId).check(Schema.isMaxLength(MAX_AI_PROVIDERS)),
})

export const AiProvidersSetEnabledPayload = Schema.Struct({
  enabled: Schema.Boolean,
  id: ProviderId,
})

export const AiUsagePayload = Schema.Struct({
  from: Schema.optionalKey(Schema.Date),
  to: Schema.optionalKey(Schema.Date),
})

export const CompleteQueryPayload = Schema.Struct({
  context: limited(AI_QUERY_LIMITS.context),
  prefix: limited(AI_QUERY_LIMITS.query),
  suffix: limited(AI_QUERY_LIMITS.query),
  type: Schema.Enum(ConnectionType),
})

export const DiagnoseConnectionPayload = Schema.Struct({
  error: redacted(4000),
  hostKind: limited(100),
  options: redacted(2000),
  passwordSet: Schema.Boolean,
  port: limited(10),
  sshEnabled: Schema.Boolean,
  type: Schema.NullOr(Schema.Enum(ConnectionType)),
  userSet: Schema.Boolean,
})

export const FiltersPayload = Schema.Struct({
  context: limited(AI_QUERY_LIMITS.context),
  prompt: limited(AI_QUERY_LIMITS.prompt),
})

export const FixQueryPayload = Schema.Struct({
  context: limited(AI_QUERY_LIMITS.context),
  editor: limited(AI_QUERY_LIMITS.query),
  error: limited(AI_QUERY_LIMITS.error),
  query: limited(AI_QUERY_LIMITS.query),
  type: Schema.Enum(ConnectionType),
})

export const UpdateQueryPayload = Schema.Struct({
  context: limited(AI_QUERY_LIMITS.context),
  editor: limited(AI_QUERY_LIMITS.query),
  images: Schema.Array(
    Schema.Struct({
      data: Schema.Uint8Array.check(
        Schema.isMaxLength(AI_QUERY_LIMITS.imageBytes)
      ),
      type: Schema.String.check(Schema.isStartingWith('image/')),
    })
  ).check(Schema.isMaxLength(AI_QUERY_LIMITS.images)),
  prompt: limited(AI_QUERY_LIMITS.prompt),
  query: limited(AI_QUERY_LIMITS.query),
  type: Schema.Enum(ConnectionType),
})

const AiProviderFields = {
  baseUrl: Schema.NullOr(Schema.String),
  enabled: Schema.Boolean,
  end: Schema.NullOr(Schema.String),
  family: Schema.NullOr(Schema.Literals(AGENT_FAMILY_NAMES)),
  id: ProviderId,
  model: Schema.NullOr(Schema.String),
  status: Schema.NullOr(
    Schema.Literals([...AI_PROVIDER_STATUSES, 'needs-plan'])
  ),
  statusAt: Schema.NullOr(Schema.Date),
}

export const AiProvider = Schema.Union([
  Schema.Struct({
    ...AiProviderFields,
    agentId: Schema.String,
    kind: Schema.Literal('agent'),
    name: Schema.String,
  }),
  Schema.Struct({
    ...AiProviderFields,
    agentId: Schema.Null,
    kind: Schema.Literals([
      ...objectEntries(AI_KEY_PROVIDERS).map(([provider]) => provider),
      'endpoint',
      'tamery',
    ]),
    name: Schema.Null,
  }),
])

const Tokens = Schema.NullOr(Schema.Number)

export const AiUsageMonth = Schema.Struct({
  calls: Schema.Number,
  cost: Tokens,
  inputTokens: Tokens,
  month: Schema.String,
  outputTokens: Tokens,
  ownKey: Schema.Boolean,
})

export const Filters = Schema.Struct({
  filters: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        column: Schema.String,
        operator: Schema.Literals(FILTER_OPERATORS),
        values: Schema.mutable(Schema.Array(Schema.String)),
      })
    )
  ),
  ignored: Schema.mutable(Schema.Array(Schema.String)),
  orderBy: Schema.Record(Schema.String, Schema.Literals(['ASC', 'DESC'])),
})

export const AiRpcs = RpcGroup.make(
  Rpc.make('AddAiProvider', {
    error: Schema.Union([
      AiEndpointRejected,
      AiKeyRefused,
      AiProvidersFull,
      AiProviderUnreachable,
      PrivateAiEndpoint,
    ]),
    payload: AiProvidersAddPayload,
  }).middleware(Auth),
  Rpc.make('ListAiProviders', {
    success: Schema.mutable(Schema.Array(AiProvider)),
  }).middleware(Permissions),
  Rpc.make('RecordAgentFailure', {
    payload: AiProvidersRecordAgentFailurePayload,
  }).middleware(Auth),
  Rpc.make('RemoveAiProvider', {
    payload: AiProvidersIdPayload,
  }).middleware(Auth),
  Rpc.make('ReorderAiProviders', {
    error: AiProvidersChanged,
    payload: AiProvidersReorderPayload,
  }).middleware(Auth),
  Rpc.make('SetAiProviderEnabled', {
    payload: AiProvidersSetEnabledPayload,
  }).middleware(Auth),
  Rpc.make('GetAiUsage', {
    payload: AiUsagePayload,
    success: Schema.mutable(Schema.Array(AiUsageMonth)),
  }).middleware(Auth),
  Rpc.make('CompleteQuery', {
    error: Schema.Union([
      AiBudgetSpent,
      AiRequestFailed,
      PaidCallsBusy,
      TooManyRequests,
      WeeklyLimitReached,
    ]),
    payload: CompleteQueryPayload,
    success: Schema.String,
  })
    .middleware(Permissions)
    .annotate(RateLimit, {
      key: 'ai-complete-query',
      limit: 1200,
      window: '1 hour',
    }),
  Rpc.make('DiagnoseConnection', {
    error: Schema.Union([AiRequestFailed, TooManyRequests]),
    payload: DiagnoseConnectionPayload,
    success: Diagnosis,
  }).middleware(Auth),
  Rpc.make('GenerateFilters', {
    error: Schema.Union([
      AiBudgetSpent,
      AiRequestFailed,
      PaidCallsBusy,
      TooManyRequests,
      WeeklyLimitReached,
    ]),
    payload: FiltersPayload,
    success: Filters,
  })
    .middleware(Permissions)
    .annotate(RateLimit, { key: 'ai-filters', limit: 100, window: '1 hour' }),
  // WARN(contract): `Permissions`, not `AiPermissions`: these run Tamery's own query model, so Tamery always pays and a user's provider never does.
  Rpc.make('FixQuery', {
    error: AiRequestFailed,
    payload: FixQueryPayload,
    success: Schema.String,
  })
    .middleware(PaidAi)
    .middleware(Permissions)
    .annotate(RequiredPermission, 'ai.query.use'),
  Rpc.make('UpdateQuery', {
    error: AiRequestFailed,
    payload: UpdateQueryPayload,
    success: Schema.String,
  })
    .middleware(PaidAi)
    .middleware(Permissions)
    .annotate(RequiredPermission, 'ai.query.use')
).middleware(RequestLog)
