import { CREDIT_TOP_UP } from '@tamery/shared/billing/credits'
import * as d from 'drizzle-orm/pg-core'

import { baseTable } from '../base-table'
import { users } from './auth'

export const creditAccounts = d.snakeCase.table('credit_accounts', {
  ...baseTable,
  autoTopUpAmount: d
    .numeric({ mode: 'number' })
    .notNull()
    .default(CREDIT_TOP_UP.autoTopUpAmount),
  autoTopUpAttemptAmount: d.numeric({ mode: 'number' }),
  // WARN(contract): The charge's Stripe idempotency key: only that charge's outcome may clear it, and a repeat under it must send the attempt's own amount and card.
  autoTopUpAttemptId: d.uuid(),
  autoTopUpAttemptPaymentMethodId: d.text(),
  autoTopUpCheckedAt: d.timestamp({ withTimezone: true }),
  autoTopUpEnabled: d.boolean().notNull().default(false),
  autoTopUpFailedAt: d.timestamp({ withTimezone: true }),
  autoTopUpPaymentMethodId: d.text(),
  autoTopUpThreshold: d
    .numeric({ mode: 'number' })
    .notNull()
    .default(CREDIT_TOP_UP.autoTopUpThreshold),
  balance: d
    .numeric({ mode: 'number', precision: 14, scale: 8 })
    .notNull()
    .default(0),
  debtCovered: d
    .numeric({ mode: 'number', precision: 14, scale: 8 })
    .notNull()
    .default(0),
  debtCoveredSince: d.timestamp({ withTimezone: true }),
  userId: d
    .uuid()
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
})

export const creditTopUps = d.snakeCase.table(
  'credit_top_ups',
  {
    ...baseTable,
    amount: d.numeric({ mode: 'number' }).notNull(),
    automatic: d.boolean().notNull(),
    reversed: d.numeric({ mode: 'number' }).notNull().default(0),
    stripePaymentIntentId: d.text().notNull().unique(),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [d.index().on(t.userId, t.createdAt)]
)
