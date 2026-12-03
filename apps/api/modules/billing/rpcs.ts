import { CREDIT_TOP_UP } from '@tamery/shared/credits'
import {
  AutoTopUpNeedsCard,
  CheckoutTimedOut,
  StripeNotConfigured,
} from '@tamery/shared/errors/billing'
import {
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { MissingPermission } from '@tamery/shared/errors/permissions'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { LogPayload } from '~/rpc/middleware'

import { Auth, Permissions, RequestLog } from '../../rpc/middleware'

const TopUpAmount = Schema.Int.check(
  Schema.isBetween({ maximum: CREDIT_TOP_UP.max, minimum: CREDIT_TOP_UP.min })
)

export const CreditsSetAutoTopUpPayload = Schema.Struct({
  amount: Schema.optionalKey(TopUpAmount),
  enabled: Schema.optionalKey(Schema.Boolean),
  threshold: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
  ),
})

export const CreditsTopUpPayload = Schema.Struct({
  amount: TopUpAmount,
  cancelUrl: Schema.String,
  successUrl: Schema.String,
})

export const SubscriptionBillingPortalPayload = Schema.Struct({
  changePlan: Schema.Boolean,
  returnUrl: Schema.String,
})

export const SubscriptionSeatsAddPayload = Schema.Struct({
  email: Schema.Trim.pipe(
    Schema.decodeTo(
      Schema.String.check(
        Schema.isPattern(z.regexes.email),
        Schema.isMaxLength(254)
      ),
      SchemaTransformation.toLowerCase()
    )
  ),
})

export const SubscriptionSeatsRemovePayload = Schema.Struct({
  id: Schema.String.check(Schema.isUUID(7)),
})

export const SubscriptionUpgradePayload = Schema.Struct({
  cancelUrl: Schema.String,
  isYearly: Schema.Boolean,
  plan: Schema.Literals(['pro', 'team']),
  successUrl: Schema.String,
})

export const UsageRecordPayload = Schema.Struct({
  feature: Schema.Literal('mcp'),
})

const CheckoutUrl = Schema.Struct({ url: Schema.String })

export const CreditsOverview = Schema.Struct({
  autoTopUp: Schema.Struct({
    amount: Schema.NullOr(Schema.Number),
    enabled: Schema.Boolean,
    failedAt: Schema.NullOr(Schema.Date),
    threshold: Schema.NullOr(Schema.Number),
  }),
  balance: Schema.Number,
  included: Schema.Struct({
    budget: Schema.Number,
    since: Schema.Date,
    spent: Schema.Number,
  }),
  topUps: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        amount: Schema.Number,
        automatic: Schema.Boolean,
        createdAt: Schema.Date,
        id: Schema.String,
      })
    )
  ),
})

export const Invoice = Schema.Struct({
  amount: Schema.Number,
  createdAt: Schema.Date,
  id: Schema.String,
  status: Schema.NullOr(Schema.String),
  url: Schema.optional(Schema.NullOr(Schema.String)),
})

const SubscriptionPlan = Schema.Literals(['pro', 'team'])

const SubscriptionStatus = Schema.NullOr(Schema.String)

export const SubscriptionListItem = Schema.Union([
  Schema.Struct({
    assignableSeats: Schema.Number,
    cancelAt: Schema.NullOr(Schema.Date),
    cancelAtPeriodEnd: Schema.NullOr(Schema.Boolean),
    id: Schema.String,
    isOwner: Schema.Literal(true),
    period: Schema.Literals(['monthly', 'yearly']),
    periodEnd: Schema.NullOr(Schema.Date),
    periodStart: Schema.NullOr(Schema.Date),
    plan: SubscriptionPlan,
    price: Schema.Number,
    seats: Schema.Number,
    status: SubscriptionStatus,
    trialEnd: Schema.NullOr(Schema.Date),
    trialStart: Schema.NullOr(Schema.Date),
  }),
  Schema.Struct({
    isOwner: Schema.Literal(false),
    plan: SubscriptionPlan,
    status: SubscriptionStatus,
  }),
])

export const Seat = Schema.Struct({ email: Schema.String, id: Schema.String })

export const UsageQuota = Schema.NullOr(
  Schema.Struct({
    max: Schema.Number,
    resetAt: Schema.Date,
    used: Schema.Number,
  })
)

export const BillingRpcs = RpcGroup.make(
  Rpc.make('GetCredits', {
    success: CreditsOverview,
  }).middleware(Auth),
  Rpc.make('SetAutoTopUp', {
    error: Schema.Union([AutoTopUpNeedsCard, BadRequest, Forbidden]),
    payload: CreditsSetAutoTopUpPayload,
    success: Schema.Struct({ charging: Schema.Boolean }),
  }).middleware(Permissions),
  Rpc.make('TopUpCredits', {
    error: Schema.Union([
      BadRequest,
      InternalError,
      MissingPermission,
      StripeNotConfigured,
    ]),
    payload: CreditsTopUpPayload,
    success: CheckoutUrl,
  }).middleware(Permissions),
  Rpc.make('ListInvoices', {
    error: NotFound,
    success: Schema.mutable(Schema.Array(Invoice)),
  }).middleware(Auth),
  Rpc.make('OpenBillingPortal', {
    error: Schema.Union([BadRequest, NotFound, StripeNotConfigured]),
    payload: SubscriptionBillingPortalPayload,
    success: CheckoutUrl,
  }).middleware(Auth),
  Rpc.make('ListSubscriptions', {
    success: Schema.mutable(Schema.Array(SubscriptionListItem)),
  }).middleware(Auth),
  Rpc.make('AddSeat', {
    error: Schema.Union([BadRequest, Conflict, NotFound, TooManyRequests]),
    payload: SubscriptionSeatsAddPayload,
    success: Schema.Struct({
      alreadyAssigned: Schema.Boolean,
      emailed: Schema.Boolean,
    }),
  }).middleware(Auth),
  Rpc.make('ListSeats', {
    success: Schema.mutable(Schema.Array(Seat)),
  }).middleware(Auth),
  Rpc.make('RemoveSeat', {
    payload: SubscriptionSeatsRemovePayload,
  }).middleware(Auth),
  Rpc.make('UpgradeSubscription', {
    error: Schema.Union([
      BadRequest,
      CheckoutTimedOut,
      Conflict,
      InternalError,
      StripeNotConfigured,
    ]),
    payload: SubscriptionUpgradePayload,
    success: CheckoutUrl,
  }).middleware(Auth),
  Rpc.make('GetUsage', {
    success: Schema.Struct({
      complete: UsageQuota,
      filters: UsageQuota,
      mcp: UsageQuota,
    }),
  })
    .middleware(Permissions)
    .annotate(LogPayload, true),
  Rpc.make('RecordUsage', {
    payload: UsageRecordPayload,
    success: UsageQuota,
  })
    .middleware(Permissions)
    .annotate(LogPayload, true)
).middleware(RequestLog)
