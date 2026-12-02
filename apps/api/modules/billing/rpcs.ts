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
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, Permissions, RequestLog } from '../../rpc/middleware'
import type { credits } from './routers/account/credits'
import type { invoices } from './routers/account/invoices'
import type { subscription } from './routers/account/subscription'
import type * as usage from './routers/usage'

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

export const BillingRpcs = RpcGroup.make(
  Rpc.make('account.credits.get', {
    success: Output<Handled<typeof credits.get>>(),
  }).middleware(Auth),
  Rpc.make('account.credits.setAutoTopUp', {
    error: Schema.Union([AutoTopUpNeedsCard, BadRequest, Forbidden]),
    payload: CreditsSetAutoTopUpPayload,
    success: Output<Handled<typeof credits.setAutoTopUp>>(),
  }).middleware(Permissions),
  Rpc.make('account.credits.topUp', {
    error: Schema.Union([
      BadRequest,
      InternalError,
      MissingPermission,
      StripeNotConfigured,
    ]),
    payload: CreditsTopUpPayload,
    success: Output<Handled<typeof credits.topUp>>(),
  }).middleware(Permissions),
  Rpc.make('account.invoices', {
    error: NotFound,
    success: Output<Handled<typeof invoices>>(),
  }).middleware(Auth),
  Rpc.make('account.subscription.billingPortal', {
    error: Schema.Union([BadRequest, NotFound, StripeNotConfigured]),
    payload: SubscriptionBillingPortalPayload,
    success: Output<Handled<typeof subscription.billingPortal>>(),
  }).middleware(Auth),
  Rpc.make('account.subscription.list', {
    success: Output<Handled<typeof subscription.list>>(),
  }).middleware(Auth),
  Rpc.make('account.subscription.seats.add', {
    error: Schema.Union([BadRequest, Conflict, NotFound, TooManyRequests]),
    payload: SubscriptionSeatsAddPayload,
    success: Output<Handled<typeof subscription.seats.add>>(),
  }).middleware(Auth),
  Rpc.make('account.subscription.seats.list', {
    success: Output<Handled<typeof subscription.seats.list>>(),
  }).middleware(Auth),
  Rpc.make('account.subscription.seats.remove', {
    payload: SubscriptionSeatsRemovePayload,
    success: Output<Handled<typeof subscription.seats.remove>>(),
  }).middleware(Auth),
  Rpc.make('account.subscription.upgrade', {
    error: Schema.Union([
      BadRequest,
      CheckoutTimedOut,
      Conflict,
      InternalError,
      StripeNotConfigured,
    ]),
    payload: SubscriptionUpgradePayload,
    success: Output<Handled<typeof subscription.upgrade>>(),
  }).middleware(Auth),
  Rpc.make('usage.get', {
    success: Output<Handled<typeof usage.get>>(),
  }).middleware(Permissions),
  Rpc.make('usage.record', {
    payload: UsageRecordPayload,
    success: Output<Handled<typeof usage.record>>(),
  }).middleware(Permissions)
).middleware(RequestLog)
