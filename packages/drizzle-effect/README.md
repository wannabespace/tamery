# @tamery/drizzle-effect

drizzle's Effect query builders on a `pg` pool: `yield* db.select().from(users)`.

```ts
const db = drizzle({ client: pool, onClientError: log, relations })
const insert = Effect.gen(function* insertUser() {
  yield* db.transaction(() => db.insert(users).values(user))
})
```

- `db.transaction(() => effect)` takes no `tx` (`effect.md` → Database). Its statements reach the connection one at a time, and a fiber that outlives its transaction dies instead of querying.
- Interrupting a query sends PostgreSQL a CancelRequest with the session's key, over a socket opened as the pool opens its own (TCP or unix socket, the pool's `stream`, TLS and `sslnegotiation`; no login, no connection slot). Its connection is kept only when the query then fails as cancelled and the server has closed the cancel's socket, so no cancel is left in flight for the next borrower; a transaction then rolls back before the interruption returns. Otherwise its connection is destroyed: at once when the cancel fails, and when a query finished first, since it may still meet the cancel. A query or cancel still running after the pool's `connectionTimeoutMillis` (5 s when unset or 0) is cut off, the query's result unknown and its backend running on until it notices. The same bound cuts off a transaction's COMMIT or ROLLBACK.
- Failures are defects (`effect.md` → Failures); `databaseError(defect)` (`code`, `constraint`) and `isLockTimeout(defect)` from `@tamery/drizzle-effect/errors` read pg's `DatabaseError`.
- Tests need Postgres: `TEST_DATABASE_URL` (its server gets a `drizzle_effect_test` database and, per cancel test, a role it drops).
