import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { subscriptions, subscriptionSeats } from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Effect, Schema, SchemaTransformation } from 'effect'
import isEmail from 'validator/lib/isEmail.js'
import normalizeEmail from 'validator/lib/normalizeEmail.js'

import { env } from '~/env'
import { sendEmail } from '~/lib/resend'
import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'
import { Redis } from '~/platform/redis'

import {
  getAssignableSeats,
  OWNER_SEATS,
  Subscriptions,
} from '../../../subscription'

const DAY_MS = 24 * 60 * 60 * 1000

const seatEmail = Schema.String.pipe(
  Schema.decodeTo(
    Schema.String.check(
      Schema.makeFilter((value: string) => isEmail(value), {
        expected: 'an email address',
      })
    ),
    SchemaTransformation.transform({
      decode: (value) => value.trim().toLowerCase(),
      encode: (value) => value,
    })
  )
)

const seatEmailLimits = Effect.gen(function* makeSeatEmailLimits() {
  const redis = yield* Redis
  return {
    byOwner: new RedisRateLimiter(redis, {
      maxRequests: 20,
      prefix: 'team-seat-email:owner:',
      window: DAY_MS,
    }),
    byRecipient: new RedisRateLimiter(redis, {
      maxRequests: 3,
      prefix: 'team-seat-email:recipient:',
      window: DAY_MS,
    }),
  }
})

const getOwnTeam = (userId: string) =>
  Effect.andThen(Subscriptions, (service) => service.get(userId)).pipe(
    Effect.map((subscription) =>
      subscription?.userId === userId && subscription.plan === 'team'
        ? subscription
        : null
    )
  )

const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  const team = yield* getOwnTeam(context.user.id)

  if (!team) {
    return []
  }

  return yield* Effect.andThen(Db, (db) =>
    db.use((query) =>
      query
        .select({ email: subscriptionSeats.email, id: subscriptionSeats.id })
        .from(subscriptionSeats)
        .where(eq(subscriptionSeats.subscriptionId, team.id))
        .orderBy(subscriptionSeats.id)
    )
  )
})

const add = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ email: seatEmail }))
  .errors({
    BAD_REQUEST: { message: 'You already have a seat on your own plan.' },
    CONFLICT: {
      message: 'Every seat is taken. Add seats or remove someone first.',
    },
    NOT_FOUND: { message: 'You need a Team plan to assign seats.' },
    TOO_MANY_REQUESTS: {
      message: 'Too many seat emails today. Try again tomorrow.',
    },
  })
  .effect(function* addHandler({
    context: { user },
    errors,
    input: { email },
  }) {
    const normalizedEmail = normalizeEmail(email) || email

    if (normalizedEmail === (normalizeEmail(user.email) || user.email)) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }

    const team = yield* getOwnTeam(user.id)

    if (!team) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    const seatEmails = yield* seatEmailLimits
    const db = yield* Db
    const inserted = yield* db.transaction(
      Effect.gen(function* assignSeat() {
        const [locked] = yield* db.use((query) =>
          query
            .select({
              plan: subscriptions.plan,
              seats: subscriptions.seats,
              status: subscriptions.status,
            })
            .from(subscriptions)
            .where(eq(subscriptions.id, team.id))
            .for('update')
        )

        const assigned = yield* db.use((query) =>
          query
            .select({ normalizedEmail: subscriptionSeats.normalizedEmail })
            .from(subscriptionSeats)
            .where(eq(subscriptionSeats.subscriptionId, team.id))
        )

        if (assigned.some((seat) => seat.normalizedEmail === normalizedEmail)) {
          return false
        }

        if (!locked) {
          return yield* Effect.fail(errors.NOT_FOUND())
        }

        if (locked.status === 'past_due' && locked.plan === 'team') {
          return yield* Effect.fail(
            errors.CONFLICT({
              message:
                'Update your payment method before assigning more seats.',
            })
          )
        }

        const assignable = getAssignableSeats(locked)

        if (assigned.length >= assignable) {
          return yield* Effect.fail(
            locked.status === 'trialing' &&
              assignable < locked.seats - OWNER_SEATS
              ? errors.CONFLICT({
                  message:
                    'During the trial you can give one seat. Add more once your plan is paid.',
                })
              : errors.CONFLICT()
          )
        }

        const [byOwner, byRecipient] = yield* Effect.promise(() =>
          Promise.all([
            seatEmails.byOwner.limit(user.id),
            seatEmails.byRecipient.limit(normalizedEmail),
          ])
        )

        if (!byOwner.success || !byRecipient.success) {
          return yield* Effect.fail(errors.TOO_MANY_REQUESTS())
        }

        yield* db.use((query) =>
          query
            .insert(subscriptionSeats)
            .values({ email, normalizedEmail, subscriptionId: team.id })
        )

        return true
      })
    )

    if (!inserted) {
      return { alreadyAssigned: true, emailed: false }
    }

    const emailed = yield* Effect.promise(() =>
      sendEmail({
        props: {
          ownerEmail: user.email,
          url: `${env.MAIN_URL}/account/plan`,
        },
        subject: 'You have a seat on a Tamery Team plan',
        template: 'TeamSeat',
        to: email,
      })
    )

    return { alreadyAssigned: false, emailed }
  })

const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* removeHandler({ context, input }) {
    const team = yield* getOwnTeam(context.user.id)

    if (!team) {
      return
    }

    yield* Effect.andThen(Db, (db) =>
      db.use((query) =>
        query
          .delete(subscriptionSeats)
          .where(
            and(
              eq(subscriptionSeats.id, input.id),
              eq(subscriptionSeats.subscriptionId, team.id)
            )
          )
      )
    )
  })

export const seats = { add, list, remove }
