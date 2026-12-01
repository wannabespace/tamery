# @tamery/drizzle-effect

drizzle's Effect query builders on a `pg` pool: `yield* db.select().from(users)`.

It runs on the `pg.Pool` the API already shares with Better Auth. `@effect/sql-pg` (and drizzle's `drizzle-orm/effect-postgres` on it) and drizzle's RC `drizzle-orm/postgres/effect` each bring their own client and a second pool.

## Quick start

```ts
import { drizzle } from '@tamery/drizzle-effect'

const db = drizzle({ client: pool, onClientError: log, relations })
const insert = db.transaction(() => db.insert(users).values(user))
```

## API

- `drizzle({ client, relations, onClientError })` returns a `Database`: every builder (`select`, `insert`, `update`, `delete`, `execute`, `query.*`) is an `Effect<A>` with no error channel and no requirements. The caller creates and ends the pool.
- `onClientError` gets the errors no query reports: a borrowed connection's `error` event, a failed cancel, a failed `ROLLBACK`. Idle connections still report to the pool's own `error` listener.
- `Defects` is the effect kind `Database` uses, exported for declarations that name the type.

## Transactions

`db.transaction(() => effect)` takes no `tx` (`effect.md` → Database): every `db` query in the body joins it, and a nested one is a savepoint. Success commits; a failure, defect or interruption rolls back and keeps the body's error. Statements reach the connection one at a time, so concurrency inside the body queues, and a fiber that outlives its transaction dies instead of querying.

## Interruption

Interrupting a query sends PostgreSQL a CancelRequest with the session's key, over a socket opened the way the pool opens its own (TCP or unix socket, the pool's `stream`, TLS and `sslnegotiation`; no login, no connection slot). The connection is kept only when the query then fails as cancelled and the server has closed the cancel's socket; a transaction then rolls back before the interruption returns. Otherwise the connection is destroyed, so no cancel in flight can hit the next borrower. A query or cancel still running after the pool's `connectionTimeoutMillis` (5 s when unset or 0) is cut off with its result unknown; the same bound covers `COMMIT` and `ROLLBACK`.

## Errors

Failures are defects (`effect.md` → Failures). `databaseError(defect)` (`code`, `constraint`, `detail`) and `isLockTimeout(defect)` from `@tamery/drizzle-effect/errors` read pg's `DatabaseError`.

## Pool and TLS

The pool's config is used as is (`ssl`, or `sslmode` as `pg` parses it), and cancels reuse it. A transaction holds one connection until it ends; cancels take no slot.

## Tests

They need Postgres at `TEST_DATABASE_URL`: its server gets a `drizzle_effect_test` database and, per cancel test, a role the test drops.
