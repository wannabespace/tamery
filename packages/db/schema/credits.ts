import * as d from 'drizzle-orm/pg-core'

import { baseTable } from '../base-table'
import { users } from './auth'

export const creditAccounts = d.snakeCase.table('credit_accounts', {
  ...baseTable,
  autoTopUpAmount: d.numeric({ mode: 'number' }).notNull().default(20),
  // oxlint-disable-next-line tamery/no-comments
  // Its id is the charge's Stripe idempotency key, and only that charge's outcome clears it.
  autoTopUpAttemptId: d.uuid(),
  autoTopUpEnabled: d.boolean().notNull().default(false),
  autoTopUpFailedAt: d.timestamp({ withTimezone: true }),
  autoTopUpPaymentMethodId: d.text(),
  autoTopUpThreshold: d.numeric({ mode: 'number' }).notNull().default(5),
  balance: d
    .numeric({ mode: 'number', precision: 14, scale: 8 })
    .notNull()
    .default(0),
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
