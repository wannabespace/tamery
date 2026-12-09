# Database dialects

- **One folder per database**: `packages/connection/dialects/<name>/` holds all only it uses, tests too.
- SQL building and gating take a `Dialect` (`getDialect(type)`), never a `ConnectionType`, which can be narrower (MariaDB). Under a resource, read `dialect` and `defaultSchema` from the `$resourceId` route context.
- A saved string keeps its type's own scheme (`mariadb://`) so it parses back to that type.
- Every `createQuery` has an entry per `Dialect`; one that cannot run is `unsupported('<Feature>')`, never a hand-thrown `Error`.
- **A row query (`core/queries/rows/`) builds its statement once**, each entry passing its engine's piece from `shape.ts`, never a `Dialect` to re-dispatch on. Values reach SQL only through `bindValue[dialect]`, filters through `filterSpellings[dialect]`; a filter never contains a `PARAMETER_PLACEHOLDERS` placeholder (the driver would bind there).
- **A statement the UI previews** is one builder returning a `CompiledQuery` that every entry executes, so the preview is what runs.
- **A `.tsx` never compares `Dialect`**: a per-engine fact is a capability (`core/catalog/capabilities.ts`), per-engine logic lives in the subject's `shape.ts`.

## MongoDB

- **Anything on Kysely or `@tamery/sql` takes a `SqlDialect`**: narrow with `isSqlDialect`, or an `unsupported()` backstop on a path the gated UI cannot reach. Check statements through `getQueryLanguage(dialect)`.
- **The executor parses, never evaluates JavaScript**, and runs only the mongosh text a `MongoDatabase` method writes; the parser enforces `read only` on any topology. `@tamery/mongo/methods` is the one method list for running, completion and the destructive and read-only checks.
- Pass a command's name apart from its options (`command('listDatabases', {…})`): the server reads the first key as the name.
- **Values cross transports as relaxed Extended JSON.**
- **The cloud proxy checks every host the driver discovers**, not only the seed: the driver skips DNS for IP literals.
- App queries target MongoDB 5.0+.

## Driver errors

- **Classify by code** in `toDriverError` (SQLSTATE, errno names, the driver's own code); a regex only where the driver gives none. A diagnosis rule lists its `codes` per dialect.
- **`codes.ts` is generated** by `bun scripts/generate-error-codes.ts` (in `packages/connection`): rerun it after a driver or tag bump, add a hand-listed code in the script, never edit a table.

## Never offer what the dialect cannot do

**`unsupported()` is a backstop, never a user path**; reaching one in the UI is a gating bug. Gate at the coarsest level that fits: feature `getCapabilities` (`mobile`: what `loaders.native.ts` opens on a phone), section `sectionAvailable`, operation `getSectionCapabilities`, form option a narrowed list in the capability table.

A section entry `false` means *no such section*; `{}` means *read-only*. Conflating them hides sections that work.

**A hidden section is hidden on every route into it**: `$tabId`'s `beforeLoad` re-checks and redirects.

## Writing the per-dialect statement

- Narrow at the *form*; a statement never quietly rewrites what the user chose.
- Use each dialect's own syntax, never emulate another's: two implementations, not a shared helper plus branches.
- **A multi-statement save runs in one `db.transaction()`.** MySQL and Oracle commit DDL: a MySQL drop-then-create warns and replays `SHOW CREATE` on failure; Oracle recreates go through `replaceWithSavedDdl`, routines and triggers through `plsqlUnit.save`.
- **SQL aliases are snake_case**; the query's `type` camelCases them.
- A catalog column only some engines expose goes in that dialect's `runtime/dialects/<type>/schema/`, never behind a cast.
- **A protocol-compatible engine is a `ConnectionType`** (MariaDB on `mysql`) when only its name and a few gates differ, a new `Dialect` when its SQL differs throughout.
- **A catalog read is Kysely too**; raw `sql` only for what no builder spells. Pin literal unions with `$narrowType`, not a cast.
- `.limit()`/`.offset()` work on SQL Server as written; never branch on the engine for paging.
- **A write never retries on reconnect**: it may have committed, and DDL is not idempotent.
- **Schema builders first; raw `sql` with `sql.id` only where none exists.** The schema goes through `withSchema`, never `alterTable('schema.table')` (builders split names on `.`).
- **SQLite**: table reads start from `userTables` (D1 fails a read touching its own objects). DDL naming a schema names the table unqualified (`CREATE INDEX "main"."i" ON "t"`), so it is built in the shape, never with `withSchema`.
- **Oracle**: dictionary names are upper case (Kysely quotes, and quoted names are case-sensitive). App SQL targets 12c (no `IF [NOT] EXISTS`, multi-row `VALUES`, SQL `BOOLEAN`, `SELECT` without `FROM`). Names fold through `suggestedName`/`submittedName`. `''` is `NULL`.
- **An Oracle resource is the service name in the string**, never one read back from the server (a second spelling adds a second resource). ORA-01466 in a read-only transaction right after DDL is an accepted edge.
- **DuckDB**: call `duckdb_*()` with parentheses (bare names hide `main`). One change per `ALTER TABLE`; no column alter on an indexed table, even one dropped earlier in the transaction.
- **SQL Server names passed as strings** (`sp_rename`, `OBJECT_ID()`) go through `mssqlQualified`, never `sql.id`.

## Cancelling a running query

- Every `Executor` takes a `queryId` and has a native `cancel`; a new transport forwards it.
- The cancel registry is keyed by connection string and id, so cancelling needs connection access.
- **A cancel or disconnect interrupts the query's fiber** (`RunningQueries`); `Transactions` calls are uninterruptible.
- **Driver calls go only through `driverCall`**, so each failure is a `DriverError` with a redacted `cause`. Pools, clients and transaction connections only through `acquireRelease`, per connection via `perConnection`.
- **Promise callers use `runQuery` on `queryRuntime`**: a second runtime misses the first's queries and transactions.

## Runner results and transactions

- **Executors keep at most `maxRows + 1` rows per result set.** One that cannot stop without cancelling reads to the end: cancelling would roll back a `DELETE … RETURNING` past the cap.
- **Remote SQLite transports hold no connection**: no sessions, a lone `BEGIN`/`COMMIT` is refused. Turso and D1 let read-only transactions write, so every transport refuses what `readsOnly` rejects. D1 sends a write transaction as one batch on commit, so a statement inside it answers with no rows.
- **DuckDB**: a file's instance closes after its last use so other tools can open it. A read-only transaction gets its own instance with `enable_external_access = false`, or a `SELECT` could read any file or URL. A missing file is refused, never created.
- **ClickHouse runs on 21.12+ with no version check**: a new statement or setting must exist there or carry a fallback. No transactions.
- **A runner tab's open transaction runs on a session** (`openSession`) outside the pool. Its state comes from `transactionStatus`, never parsing. Skip the post-run refresh while open (it would wait on the locks). SQL Server sessions send plain batches (`sp_executesql` rejects `@@TRANCOUNT` changes); the session pool keeps `min: 1` or the reaper closes the transaction.
- **Every `beginTransaction` honours the `TransactionSettings`** its engine can spell; ignoring them turns `BEGIN READ ONLY` writable. SQL Server's `BEGIN TRAN` carries neither setting; Oracle's `SET TRANSACTION` takes read-only or an isolation level, never both.
- **A multi-user transport passes the caller as `ownerId`** on every transaction call; a `txId` alone never drives another user's transaction.
