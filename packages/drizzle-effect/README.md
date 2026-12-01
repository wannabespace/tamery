# drizzle-effect

Drizzle's Effect query builders on your own database driver's pool: `yield* db.select().from(users)`. Each engine has its own entry; today that is `drizzle-effect/pg` for node-postgres (`pg`).

Use it when the app already has a `pg.Pool` (shared with Better Auth, migrations or other libraries) and you want drizzle's builders as Effects on that same pool. The alternatives bring a second client:

- `@effect/sql-pg`, and drizzle's `drizzle-orm/effect-postgres` on top of it, give typed SQL errors but run their own client and pool.
- drizzle's `drizzle-orm/postgres/effect` runs on drizzle's own Postgres wire client, new in the 1.0 RC, with its own pool too.

## Install

```sh
pnpm add drizzle-effect drizzle-orm@rc effect pg
pnpm add -D @types/pg
```

## Quick start

```ts
import { drizzle } from 'drizzle-effect/pg'
import { defineRelations } from 'drizzle-orm'
import { pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { Effect } from 'effect'
import { Pool } from 'pg'

const users = pgTable('users', {
  id: uuid().primaryKey(),
  email: text().notNull(),
})
const posts = pgTable('posts', {
  id: uuid().primaryKey(),
  authorId: uuid('author_id').notNull(),
  title: text().notNull(),
})
const relations = defineRelations({ posts, users }, (r) => ({
  posts: { author: r.one.users({ from: r.posts.authorId, to: r.users.id }) },
  users: { posts: r.many.posts() },
}))

const pool = new Pool({ connectionString: process.env.DATABASE_URL })
pool.on('error', console.error)
const db = drizzle({ client: pool, relations })

const program = Effect.gen(function* () {
  const id = crypto.randomUUID()
  yield* db.transaction(() =>
    Effect.gen(function* () {
      yield* db.insert(users).values({ email: 'ada@example.com', id })
      yield* db
        .insert(posts)
        .values({ authorId: id, id: crypto.randomUUID(), title: 'Hello' })
    })
  )
  return yield* db.query.users.findFirst({
    where: { id },
    with: { posts: true },
  })
})

await Effect.runPromise(program).finally(() => pool.end())
```

## API

Everything below comes from `drizzle-effect/pg`. The package has no root entry.

| Export | What it is |
| --- | --- |
| `drizzle({ client, relations })` | Returns a `Database` on `client`, a `pg.Pool` you create, configure and end. It takes no other options: sizing and timeouts are the pool's. |
| `Database<TRelations>` | drizzle's `PgEffectDatabase`. Every builder (`select`, `insert`, `update`, `delete`, `execute`, `query.*`) is an `Effect<A>`: no error channel, no requirements. `transaction` takes no `tx`. |
| `Defects` | The effect kind `Database` uses. Exported so your declarations that name a `Database` type compile. |
| `databaseError(defect)` | pg's `DatabaseError` (`code`, `constraint`, `detail`) inside a defect, or `null`. |
| `isLockTimeout(defect)` | `true` for SQLSTATE `55P03` (`lock_timeout`, `NOWAIT`). |

Errors no query reports (a borrowed connection's `error` event, a failed cancel, a failed `ROLLBACK`) are emitted on the pool's `error` event with their client, where `pg` reports idle connections' errors. Keep a `pool.on('error', ...)` listener: without one, `pg` and this package crash the process on such an error.

## Transactions

```ts
const transfer = db.transaction(() =>
  Effect.gen(function* () {
    yield* db
      .update(accounts)
      .set({ balance: sql`balance - 10` })
      .where(eq(accounts.id, from))
    yield* db
      .update(accounts)
      .set({ balance: sql`balance + 10` })
      .where(eq(accounts.id, to))
  })
)
```

- Every `db` query inside the body joins the transaction, with no `tx` to pass down. A query on another `drizzle()` instance never joins.
- A nested `db.transaction` is a savepoint: its failure rolls back only its own statements.
- Success commits. A failure, a defect or an interruption rolls back, and the body's own error is kept. A `COMMIT` that Postgres answers with `ROLLBACK` is a defect.
- The transaction's statements reach its connection one at a time, so `Effect.all(..., { concurrency: 'unbounded' })` inside the body queues instead of failing.
- A forked fiber that outlives its transaction dies with `The transaction already ended` instead of querying a connection someone else may now hold.

## Interruption

`pg` cannot abort a sent statement, so interrupting a query sends Postgres a CancelRequest with the session's key. The cancel opens a short socket the way the pool does (TCP or unix socket, the pool's `stream`, TLS and `sslnegotiation`) and needs no login and no connection slot.

| Outcome | Connection |
| --- | --- |
| The query fails as cancelled (`57014`) and Postgres then closes the cancel's socket | Kept. In a transaction, it rolls back before the interruption returns. |
| The cancel fails, or the query ends any other way | Destroyed, so no cancel in flight can hit the next borrower's query. |
| The query or the cancel still runs after the timeout | Destroyed. The query's result is unknown and its backend runs on until it notices. |

The timeout is the pool's `connectionTimeoutMillis`, or 5 s when it is unset or `0`. It also bounds a transaction's `COMMIT` and `ROLLBACK`. Behind a pooler such as PgBouncer, the pooler must forward the cancel before it closes the cancel's socket.

## Errors

Query failures are defects, not typed errors: catch the ones you expect and read pg's error from the defect.

```ts
import { databaseError } from 'drizzle-effect/pg'

const insertOnce = db
  .insert(users)
  .values(user)
  .pipe(
    Effect.catchDefect((defect) =>
      databaseError(defect)?.code === '23505' ? Effect.void : Effect.die(defect)
    )
  )
```

## Pool and TLS

- The pool's config is used as is: `ssl`, or `sslmode` in the connection string as `pg` parses it. Cancels use the same TLS settings.
- Sizing: a transaction holds one connection until it ends, and a query outside a transaction borrows one for its duration. Cancels take no slot.
- `connectionTimeoutMillis` is `pg`'s wait for a free or new connection, and this package's bound on cancels, `COMMIT` and `ROLLBACK`.

## Compatibility

| Peer                   | Tested     | Range                    |
| ---------------------- | ---------- | ------------------------ |
| `drizzle-orm`          | 1.0.0-rc.6 | `1.0.0-rc.6 \|\| ^1.0.0` |
| `effect`               | 4.1.7      | `^4.1.7`                 |
| `pg`                   | 8.23.1     | `^8.23.1`                |
| `@types/pg` (optional) | 8.23.1     | `^8.23.1`                |
| Node.js                | 24         | `>=22`                   |
| Bun                    | 1.4        |                          |
| PostgreSQL             | 18         |                          |

It extends drizzle's Effect session from the 1.0 RC and reads `pg` internals (the session key, `Connection`), so a new drizzle RC or `pg` minor can break it inside these ranges. ESM only.

## Development

Tests need Postgres at `TEST_DATABASE_URL` (default `postgres://postgres:postgres@localhost:5432/tamery_test`). They create a `drizzle_effect_test` database and, per cancel test, a role they drop.

```sh
pnpm test
pnpm build
pnpm test:pack
```

`test:pack` packs the tarball, installs it with `drizzle-orm@rc effect pg` into a throwaway npm project (`smoke/`), and runs [`scripts/smoke.ts`](./scripts/smoke.ts) there against the same Postgres: a query, a committed and a rolled-back transaction, and `databaseError` on a unique violation.

Another engine gets its own folder and entry: `src/<engine>/index.ts`, listed in `tsdown.config.ts`, `exports` and `publishConfig.exports` as `./<engine>`.

Publish with `pnpm publish`: it builds `dist` and swaps `exports` for the `publishConfig` paths. `npm publish` would ship the source paths. A release bumps `version` on `main`, then runs the **Build and publish drizzle-effect** workflow by hand (Actions → Run workflow); it type-checks, runs this package's and `apps/api`'s tests on Postgres 18 (failing on any skipped test), builds, runs `test:pack` and publishes through npm trusted publishing with provenance.

## License

MIT, see [LICENSE](./LICENSE).
