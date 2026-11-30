# @tamery/drizzle-effect

drizzle's Effect query builders on a `pg` pool: `yield* db.select().from(users)`.

```ts
const db = drizzle({ client: pool, onClientError: log, relations })
yield * db.transaction(() => db.insert(users).values(user))
```

- `db.transaction(() => effect)` takes no `tx`: every `db` query inside joins it, a nested call is a savepoint, and its statements reach the connection one at a time.
- Interrupting a query cancels it with `pg_cancel_backend` from a connection outside the pool (5 s to connect); when that fails the query's connection is closed. A transaction then rolls back before the interruption returns.
- Every database failure is a defect: a query dies as `EffectDrizzleQueryError` with pg's `DatabaseError` in its cause. Read it with `databaseError(defect)` (`code`, `constraint`) or `isLockTimeout(defect)` from `@tamery/drizzle-effect/errors`.
- Tests need Postgres: `TEST_DATABASE_URL` (its server gets a `drizzle_effect_test` database).
