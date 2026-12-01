import assert from 'node:assert/strict'
import process from 'node:process'

import { databaseError, drizzle } from 'drizzle-effect/pg'
import { defineRelations, eq, sql } from 'drizzle-orm'
import { pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { Effect, Exit } from 'effect'
import { Pool } from 'pg'

const users = pgTable('drizzle_effect_smoke', {
  email: text().notNull().unique(),
  id: uuid().primaryKey(),
})

const pool = new Pool({
  connectionString: Object.assign(
    new URL(
      process.env.TEST_DATABASE_URL ??
        'postgres://postgres:postgres@localhost:5432/tamery_test'
    ),
    { pathname: '/postgres' }
  ).href,
})
pool.on('error', (error) => {
  throw error
})
const db = drizzle({ client: pool, relations: defineRelations({ users }) })

const newUser = () => {
  const id = crypto.randomUUID()
  return { email: `${id}@smoke.test`, id }
}

const program = Effect.gen(function* smoke() {
  yield* db.execute(sql`DROP TABLE IF EXISTS drizzle_effect_smoke`)
  yield* db.execute(
    sql`CREATE TABLE drizzle_effect_smoke (id uuid PRIMARY KEY, email text NOT NULL UNIQUE)`
  )

  const committed = newUser()
  yield* db.transaction(() => db.insert(users).values(committed))

  const rolledBack = newUser()
  const rollback = yield* Effect.exit(
    db.transaction(() =>
      db
        .insert(users)
        .values(rolledBack)
        .pipe(Effect.andThen(Effect.fail('rollback')))
    )
  )
  assert.ok(Exit.isFailure(rollback))

  const rows = yield* db.select().from(users)
  assert.deepEqual(rows, [committed])
  assert.deepEqual(
    yield* db.query.users.findFirst({ where: { id: committed.id } }),
    committed
  )

  const duplicate = yield* db
    .insert(users)
    .values({ ...newUser(), email: committed.email })
    .pipe(
      Effect.as(null),
      Effect.catchDefect((defect) => Effect.succeed(databaseError(defect)))
    )
  assert.equal(duplicate?.code, '23505')
  assert.equal(duplicate?.constraint, 'drizzle_effect_smoke_email_key')

  yield* db.delete(users).where(eq(users.id, committed.id))
  yield* db.execute(sql`DROP TABLE drizzle_effect_smoke`)
})

await Effect.runPromise(program).finally(() => pool.end())
console.log('drizzle-effect/pg smoke passed')
