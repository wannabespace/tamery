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

import { Auth, LogPayload, Permissions, RequestLog } from '../../rpc/middleware'

const TopUpAmount = Schema.Int.check(
  Schema.isBetween({ maximum: CREDIT_TOP_UP.max, minimum: CREDIT_TOP_UP.min })
)

const CheckoutUrl = Schema.Struct({ url: Schema.String })

const SubscriptionPlan = Schema.Literals(['pro', 'team'])

const SubscriptionStatus = Schema.NullOr(Schema.String)

const UsageQuota = Schema.NullOr(
  Schema.Struct({
    max: Schema.Number,
    resetAt: Schema.Date,
    used: Schema.Number,
  })
)

export const GetCredits = Rpc.make('GetCredits', {
  success: Schema.Struct({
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
  }),
}).middleware(Auth)

export const SetAutoTopUp = Rpc.make('SetAutoTopUp', {
  error: Schema.Union([AutoTopUpNeedsCard, BadRequest, Forbidden]),
  payload: {
    amount: Schema.optionalKey(TopUpAmount),
    enabled: Schema.optionalKey(Schema.Boolean),
    threshold: Schema.optionalKey(
      Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
    ),
  },
  success: Schema.Struct({ charging: Schema.Boolean }),
}).middleware(Permissions)

export const TopUpCredits = Rpc.make('TopUpCredits', {
  error: Schema.Union([
    BadRequest,
    InternalError,
    MissingPermission,
    StripeNotConfigured,
  ]),
  payload: {
    amount: TopUpAmount,
    cancelUrl: Schema.String,
    successUrl: Schema.String,
  },
  success: CheckoutUrl,
}).middleware(Permissions)

export const ListInvoices = Rpc.make('ListInvoices', {
  error: NotFound,
  success: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        amount: Schema.Number,
        createdAt: Schema.Date,
        id: Schema.String,
        status: Schema.NullOr(Schema.String),
        url: Schema.optional(Schema.NullOr(Schema.String)),
      })
    )
  ),
}).middleware(Auth)

export const OpenBillingPortal = Rpc.make('OpenBillingPortal', {
  error: Schema.Union([BadRequest, NotFound, StripeNotConfigured]),
  payload: { changePlan: Schema.Boolean, returnUrl: Schema.String },
  success: CheckoutUrl,
}).middleware(Auth)

export const ListSubscriptions = Rpc.make('ListSubscriptions', {
  success: Schema.mutable(
    Schema.Array(
      Schema.Union([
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
    )
  ),
}).middleware(Auth)

export const AddSeat = Rpc.make('AddSeat', {
  error: Schema.Union([BadRequest, Conflict, NotFound, TooManyRequests]),
  payload: {
    email: Schema.Trim.pipe(
      Schema.decodeTo(
        Schema.String.check(
          Schema.isPattern(z.regexes.email),
          Schema.isMaxLength(254)
        ),
        SchemaTransformation.toLowerCase()
      )
    ),
  },
  success: Schema.Struct({
    alreadyAssigned: Schema.Boolean,
    emailed: Schema.Boolean,
  }),
}).middleware(Auth)

export const ListSeats = Rpc.make('ListSeats', {
  success: Schema.mutable(
    Schema.Array(Schema.Struct({ email: Schema.String, id: Schema.String }))
  ),
}).middleware(Auth)

export const RemoveSeat = Rpc.make('RemoveSeat', {
  payload: { id: Schema.String.check(Schema.isUUID(7)) },
}).middleware(Auth)

export const UpgradeSubscription = Rpc.make('UpgradeSubscription', {
  error: Schema.Union([
    BadRequest,
    CheckoutTimedOut,
    Conflict,
    InternalError,
    StripeNotConfigured,
  ]),
  payload: {
    cancelUrl: Schema.String,
    isYearly: Schema.Boolean,
    plan: SubscriptionPlan,
    successUrl: Schema.String,
  },
  success: CheckoutUrl,
}).middleware(Auth)

export const GetUsage = Rpc.make('GetUsage', {
  success: Schema.Struct({
    complete: UsageQuota,
    filters: UsageQuota,
    mcp: UsageQuota,
  }),
})
  .middleware(Permissions)
  .annotate(LogPayload, true)

export const RecordUsage = Rpc.make('RecordUsage', {
  payload: { feature: Schema.Literal('mcp') },
  success: UsageQuota,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)

export const BillingRpcs = RpcGroup.make(
  GetCredits,
  SetAutoTopUp,
  TopUpCredits,
  ListInvoices,
  OpenBillingPortal,
  ListSubscriptions,
  AddSeat,
  ListSeats,
  RemoveSeat,
  UpgradeSubscription,
  GetUsage,
  RecordUsage
).middleware(RequestLog)
