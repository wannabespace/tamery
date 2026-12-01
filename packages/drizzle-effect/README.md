# @tamery/drizzle-effect

drizzle's Effect query builders on a `pg` pool: `yield* db.select().from(users)`.

```ts
const db = drizzle({ client: pool, onClientError: log, relations })
const insert = Effect.gen(function* insertUser() {
  yield* db.transaction(() => db.insert(users).values(user))
})
```

- `db.transaction(() => effect)` takes no `tx` (`effect.md` → Database). Its statements reach the connection one at a time, and a fiber that outlives its transaction dies instead of querying.
- Interrupting a query sends PostgreSQL a CancelRequest with the session's key (TLS when the pool uses it; no login, no connection slot). When the query then fails as cancelled, its connection is kept and a transaction rolls back before the interruption returns. Otherwise its connection is destroyed: a query that finished first may still meet the cancel, and one still running after the pool's `connectionTimeoutMillis` (5 s when unset) is cut off with its result unknown, its backend running on until it notices. The same bound cuts off a transaction's COMMIT or ROLLBACK.
- Failures are defects (`effect.md` → Failures); `databaseError(defect)` (`code`, `constraint`) and `isLockTimeout(defect)` from `@tamery/drizzle-effect/errors` read pg's `DatabaseError`.
- Tests need Postgres: `TEST_DATABASE_URL` (its server gets a `drizzle_effect_test` database and, per cancel test, a role it drops).
