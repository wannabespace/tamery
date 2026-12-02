import { subscriptions, subscriptionSeats } from '@tamery/db/schema'
import {
  BadRequest,
  Conflict,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { and, eq } from 'drizzle-orm'
import { Effect } from 'effect'
import { RateLimiter } from 'effect/persistence'
import normalizeEmail from 'validator/lib/normalizeEmail.js'

import { Emails } from '~/lib/resend'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { CurrentSession } from '~/rpc/context'

import type {
  SubscriptionSeatsAddPayload,
  SubscriptionSeatsRemovePayload,
} from '../../../rpcs'
import {
  getAssignableSeats,
  OWNER_SEATS,
  Subscriptions,
} from '../../../subscription'

const getOwnTeam = (userId: string) =>
  Effect.andThen(Subscriptions, (service) => service.get(userId)).pipe(
    Effect.map((subscription) =>
      subscription?.userId === userId && subscription.plan === 'team'
        ? subscription
        : null
    )
  )

const noTeam = () =>
  new NotFound({ message: 'You need a Team plan to assign seats.' })

const list = Effect.fn(function* list() {
  const { user } = yield* CurrentSession
  const team = yield* getOwnTeam(user.id)

  if (!team) {
    return []
  }

  return yield* Effect.andThen(Db, (db) =>
    db
      .select({ email: subscriptionSeats.email, id: subscriptionSeats.id })
      .from(subscriptionSeats)
      .where(eq(subscriptionSeats.subscriptionId, team.id))
      .orderBy(subscriptionSeats.id)
  )
})

const add = Effect.fn(function* add({
  email,
}: typeof SubscriptionSeatsAddPayload.Type) {
  const { user } = yield* CurrentSession
  const normalizedEmail = normalizeEmail(email) || email

  if (normalizedEmail === (normalizeEmail(user.email) || user.email)) {
    return yield* new BadRequest({
      message: 'You already have a seat on your own plan.',
    })
  }

  const team = yield* getOwnTeam(user.id)

  if (!team) {
    return yield* noTeam()
  }

  const limiter = yield* RateLimiter.RateLimiter
  const db = yield* Db
  const config = yield* ApiConfig
  const inserted = yield* db.transaction(() =>
    Effect.gen(function* assignSeat() {
      const [locked] = yield* db
        .select({
          plan: subscriptions.plan,
          seats: subscriptions.seats,
          status: subscriptions.status,
        })
        .from(subscriptions)
        .where(eq(subscriptions.id, team.id))
        .for('update')

      const assigned = yield* db
        .select({ normalizedEmail: subscriptionSeats.normalizedEmail })
        .from(subscriptionSeats)
        .where(eq(subscriptionSeats.subscriptionId, team.id))

      if (assigned.some((seat) => seat.normalizedEmail === normalizedEmail)) {
        return false
      }

      if (!locked) {
        return yield* noTeam()
      }

      if (locked.status === 'past_due' && locked.plan === 'team') {
        return yield* new Conflict({
          message: 'Update your payment method before assigning more seats.',
        })
      }

      const assignable = getAssignableSeats(locked)

      if (assigned.length >= assignable) {
        return yield* new Conflict({
          message:
            locked.status === 'trialing' &&
            assignable < locked.seats - OWNER_SEATS
              ? 'During the trial you can give one seat. Add more once your plan is paid.'
              : 'Every seat is taken. Add seats or remove someone first.',
        })
      }

      const allowed = yield* Effect.all(
        [
          { key: `team-seat-email:owner:${user.id}`, limit: 20 },
          { key: `team-seat-email:recipient:${normalizedEmail}`, limit: 3 },
        ].map((seatEmails) =>
          limiter.consume({ ...seatEmails, window: '1 day' }).pipe(
            Effect.as(true),
            Effect.catchReason(
              'RateLimiterError',
              'RateLimitExceeded',
              () => Effect.succeed(false),
              (reason) => Effect.die(reason)
            )
          )
        ),
        { concurrency: 'unbounded' }
      )

      if (allowed.includes(false)) {
        return yield* new TooManyRequests({
          message: 'Too many seat emails today. Try again tomorrow.',
        })
      }

      yield* db
        .insert(subscriptionSeats)
        .values({ email, normalizedEmail, subscriptionId: team.id })

      return true
    })
  )

  if (!inserted) {
    return { alreadyAssigned: true, emailed: false }
  }

  const emails = yield* Emails
  const emailed = yield* emails.send({
    props: {
      ownerEmail: user.email,
      url: `${config.MAIN_URL}/account/plan`,
    },
    subject: 'You have a seat on a Tamery Team plan',
    template: 'TeamSeat',
    to: email,
  })

  return { alreadyAssigned: false, emailed }
})

const remove = Effect.fn(function* remove(
  input: typeof SubscriptionSeatsRemovePayload.Type
) {
  const { user } = yield* CurrentSession
  const team = yield* getOwnTeam(user.id)

  if (!team) {
    return
  }

  yield* Effect.andThen(Db, (db) =>
    db
      .delete(subscriptionSeats)
      .where(
        and(
          eq(subscriptionSeats.id, input.id),
          eq(subscriptionSeats.subscriptionId, team.id)
        )
      )
  )
})

export const seats = { add, list, remove }
