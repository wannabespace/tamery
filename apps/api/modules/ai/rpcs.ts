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
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { objectEntries } from '@tamery/shared/utils'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import {
  Auth,
  PaidAi,
  Permissions,
  RequestLog,
  RequiredPermission,
} from '../../rpc/middleware'
import type { aiProviders } from './routers/account/ai-providers'
import type { aiUsage } from './routers/account/ai-usage'
import type { completeQuery } from './routers/ai/complete-query'
import type { diagnoseConnection } from './routers/ai/diagnose-connection'
import type { filters } from './routers/ai/filters'
import type { fixQuery } from './routers/ai/fix-query'
import type { updateQuery } from './routers/ai/update-query'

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

export const AiRpcs = RpcGroup.make(
  Rpc.make('account.aiProviders.add', {
    error: Schema.Union([
      AiEndpointRejected,
      AiKeyRefused,
      AiProvidersFull,
      AiProviderUnreachable,
      PrivateAiEndpoint,
    ]),
    payload: AiProvidersAddPayload,
    success: Output<Handled<typeof aiProviders.add>>(),
  }).middleware(Auth),
  Rpc.make('account.aiProviders.list', {
    success: Output<Handled<typeof aiProviders.list>>(),
  }).middleware(Permissions),
  Rpc.make('account.aiProviders.recordAgentFailure', {
    payload: AiProvidersRecordAgentFailurePayload,
    success: Output<Handled<typeof aiProviders.recordAgentFailure>>(),
  }).middleware(Auth),
  Rpc.make('account.aiProviders.remove', {
    payload: AiProvidersIdPayload,
    success: Output<Handled<typeof aiProviders.remove>>(),
  }).middleware(Auth),
  Rpc.make('account.aiProviders.reorder', {
    error: AiProvidersChanged,
    payload: AiProvidersReorderPayload,
    success: Output<Handled<typeof aiProviders.reorder>>(),
  }).middleware(Auth),
  Rpc.make('account.aiProviders.setEnabled', {
    payload: AiProvidersSetEnabledPayload,
    success: Output<Handled<typeof aiProviders.setEnabled>>(),
  }).middleware(Auth),
  Rpc.make('account.aiUsage', {
    payload: AiUsagePayload,
    success: Output<Handled<typeof aiUsage>>(),
  }).middleware(Auth),
  Rpc.make('ai.completeQuery', {
    error: Schema.Union([
      AiBudgetSpent,
      AiRequestFailed,
      PaidCallsBusy,
      TooManyRequests,
      WeeklyLimitReached,
    ]),
    payload: CompleteQueryPayload,
    success: Output<Handled<typeof completeQuery>>(),
  }).middleware(Permissions),
  Rpc.make('ai.diagnoseConnection', {
    error: Schema.Union([AiRequestFailed, TooManyRequests]),
    payload: DiagnoseConnectionPayload,
    success: Output<Handled<typeof diagnoseConnection>>(),
  }).middleware(Auth),
  Rpc.make('ai.filters', {
    error: Schema.Union([
      AiBudgetSpent,
      AiRequestFailed,
      PaidCallsBusy,
      TooManyRequests,
      WeeklyLimitReached,
    ]),
    payload: FiltersPayload,
    success: Output<Handled<typeof filters>>(),
  }).middleware(Permissions),
  // WARN(contract): `Permissions`, not `AiPermissions`: these run Tamery's own query model, so Tamery always pays and a user's provider never does.
  Rpc.make('ai.fixQuery', {
    error: AiRequestFailed,
    payload: FixQueryPayload,
    success: Output<Handled<typeof fixQuery>>(),
  })
    .middleware(PaidAi)
    .middleware(Permissions)
    .annotate(RequiredPermission, 'ai.query.use'),
  Rpc.make('ai.updateQuery', {
    error: AiRequestFailed,
    payload: UpdateQueryPayload,
    success: Output<Handled<typeof updateQuery>>(),
  })
    .middleware(PaidAi)
    .middleware(Permissions)
    .annotate(RequiredPermission, 'ai.query.use')
).middleware(RequestLog)
