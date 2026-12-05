import { timestamp, uuid } from 'drizzle-orm/pg-core'
import { SecureRandom } from 'effect/crypto'

export const baseTable = {
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  id: uuid().$defaultFn(SecureRandom.uuidV7Unsafe).primaryKey(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
}
