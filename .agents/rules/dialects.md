# Database dialects

- **One folder per database**: `packages/connection/dialects/<name>/` holds all only it uses, tests too; shared code stays outside.
- Code that builds or gates SQL takes a `Dialect` (`getDialect(type)`), never a `ConnectionType`, which can be narrower (MariaDB).
- Under a resource, read `dialect` and `defaultSchema` from the `$resourceId` route context; never convert `connection.type` again.
- A saved string keeps its type's own scheme (`mariadb://`) so it parses back to that type.
- Every `createQuery` supplies an entry per `Dialect`; one that cannot run is `unsupported('<Feature>')`, never a hand-thrown `Error`.
- **A write is a `createQuery` too**: raw `sql` per dialect, no shared wrapper around it; file layout and shared statements: `architecture.md`.
- **A row query (`core/queries/rows/`) builds its statement once** in a local function taking `db`; each entry passes its engine's piece from `shape.ts`, never a `Dialect` to re-dispatch on. Values reach SQL only through `bindValue[dialect]`, filters through `filterSpellings[dialect]`. A SQL filter never contains a `PARAMETER_PLACEHOLDERS` placeholder (the driver would bind another value there).
- **A statement the UI previews** is one builder in the subject's shape returning a `CompiledQuery` that every dialect entry executes, so the preview shows exactly what runs.
- **Per-dialect capabilities live in `core/catalog/capabilities.ts`**, one entry per `Dialect`. **A `.tsx` never compares `Dialect`**: a per-engine fact is a capability, per-engine logic lives in the subject's `shape.ts`.

## MongoDB

- **Anything on Kysely or `@tamery/sql` takes a `SqlDialect`.** Narrow with `isSqlDialect` (a language-family check a `.tsx` may call); a SQL-only path the gated UI cannot reach narrows with an `unsupported()` backstop. Check statements through `getQueryLanguage(dialect)`.
- **The executor parses, never evaluates JavaScript**, and runs only the mongosh text a `MongoDatabase` method writes. `@tamery/mongo/methods` is the one method list for running, completion and the destructive and read-only checks; a new method goes there with its effect.
- Pass a command's name apart from its options (`command('listDatabases', {…})`): the server reads the first key as the name, and `sort-keys` would reorder a literal.
- **Values cross transports as relaxed Extended JSON**, read with `promoteValues: false` so whole-number doubles and big Longs keep their type.
- **An empty collection still gets a synthesized `_id` column**, or the first insert is unreachable.
- `read only` is enforced by the parser, on any topology.
- **The cloud proxy checks every host the driver discovers**, not only the seed: the driver skips DNS for IP literals.
- App queries target MongoDB 5.0+.

## Driver errors

- **Classify by code; a regex only where the driver gives none**: `toDriverError` (`errors/`) reads SQLSTATE, errno names, numbers or the driver's own code; text only for DuckDB's type prefix, SQLite's bare `SQLITE_ERROR`, D1's suffix and socket, TLS and SSH failures. A diagnosis rule lists its `codes` per dialect; its regex still serves errors that arrive as text.
- **`codes.ts` is generated** by `bun scripts/generate-error-codes.ts` (in `packages/connection`) from pinned source tags and the installed drivers: rerun it after a driver or tag bump, never edit a table. A hand-listed code (Oracle `ORA-`, SQL Server) is added in the script.

## Never offer what the dialect cannot do

**`unsupported()` is a backstop, never a user path**; reaching one in the UI is a gating bug. Gate at the coarsest level that fits: whole feature `getCapabilities`, whole section `sectionAvailable`, whole operation `getSectionCapabilities`, one operation the section's own rule, one form option a narrowed list in the capability table.

A section entry `false` means *no such section* (no list query); `{}` means *read-only*. Conflating them hides sections that work.

**A hidden section is hidden on every route into it**: `$tabId`'s `beforeLoad` re-checks and redirects, so a deep link never mounts it.

## Writing the per-dialect statement

- Narrow at the *form*; a statement never quietly rewrites what the user chose.
- Use each dialect's own syntax, never emulate another's: two implementations, not a shared helper plus branches.
- **A multi-statement save runs in one `db.transaction()`.** MySQL and Oracle commit DDL, so a MySQL drop-then-create still warns, fits what it can into one `ALTER TABLE` and replays `SHOW CREATE` (with the saved `DEFINER`) on failure; Oracle recreates go through `replaceWithSavedDdl`, routines and triggers through `plsqlUnit.save` (a unit that fails to compile is still created, INVALID).
- **SQL aliases are snake_case**; the query's `type` camelCases them in `.pipe()`.
- A catalog column only some engines expose goes in that dialect's `runtime/dialects/<type>/schema/`, never behind a cast.
- **A protocol-compatible engine is a `ConnectionType`** (MariaDB on `mysql`) when only its name and a few gates differ, a new `Dialect` when its SQL differs throughout; a type lacking what its dialect offers gates by type. A MariaDB-only name is read only after `version() LIKE '%MariaDB%'` (MySQL fails the whole statement on an unknown name), typed in `MariadbTables` and reached through `db.$extendTables` in that branch only.
- **A catalog read is Kysely too** (`eb.case()`, `eb.exists()`, `eb.or()`); raw `sql` only for what no builder spells, inside `.then()` (a case branch, not a promise). Pin literal unions with `$narrowType`, not a cast.
- `.limit()`/`.offset()` work on SQL Server as written; never branch on the engine for paging.
- **A write never retries on reconnect**: it may have committed, and DDL is not idempotent.
- **Schema builders first; raw `sql` with `sql.id` only where none exists.** The schema always goes through `withSchema`, never `alterTable('schema.table')` (builders split names on `.`).
- **SQLite**: table reads start from `userTables` (D1 fails a read touching its own objects). DDL naming a schema elsewhere names the table unqualified (`CREATE INDEX "main"."i" ON "t"`), so it is built in the shape, never with `withSchema`.
- **Oracle**: dictionary names are upper case (`ALL_TAB_COLS`): Kysely quotes, and quoted names are case-sensitive. Other spelling belongs to its query compiler. App SQL targets 12c (no `IF [NOT] EXISTS`, multi-row `VALUES`, SQL `BOOLEAN`, `SELECT` without `FROM`). Names fold through `suggestedName`/`submittedName`. A `LONG` column goes through no function, `CASE` or comparison. `''` is `NULL`.
- **An Oracle resource is the service name in the string**, never one read back from the server (a second spelling adds a second resource). ORA-01466 in a read-only transaction right after DDL is an accepted edge.
- **DuckDB**: call `duckdb_*()` with parentheses (bare names hide `main`); keep reads to `current_database()`. One change per `ALTER TABLE`; no column alter on an indexed table, even one dropped earlier in the transaction.
- **SQL Server names passed as strings** (`sp_rename`, `OBJECT_ID()`) go through `mssqlQualified`, never `sql.id`.

## Cancelling a running query

- Aborting a request never stops the database: every `Executor` takes a `queryId` and has a native `cancel`; a new transport forwards it like every other method.
- Postgres and MySQL cancel over a **separate** connection (the pool's one is busy).
- SQLite's `cancel` stays a no-op: `node:sqlite` has finished before a cancel arrives, and a Turso or D1 request cannot be called back.
- The cancel registry is keyed by connection string and id, so cancelling needs connection access.
- **A cancel interrupts the query's fiber** (`RunningQueries`): the driver's cancel runs in its interruption finalizer; the caller still answers from the driver's promise, so its cancel error is the reply.
- **Driver calls go only through `driverCall`** (`queries/driver.ts`), so each failure is a `DriverError` whose redacted `cause` is the driver's error. Pools, clients and transaction connections only through `acquireRelease`, per connection via `perConnection`.
- **Promise callers use `runQuery` on `queryRuntime`**, rejecting with that `cause`; a second runtime misses the first's queries and transactions.

## Runner results and transactions

- **Executors keep at most `maxRows + 1` rows per result set.** One that cannot stop reading without cancelling reads to the end: cancelling would roll back a `DELETE … RETURNING` past the cap.
- **Remote SQLite transports hold no connection**: no sessions, and a lone `BEGIN`/`COMMIT` is refused. Turso and D1 let read-only transactions write, so every transport refuses what `readsOnly` rejects. D1 has no interactive transactions: a write transaction sends its statements as one atomic batch on commit, so a statement inside it answers with no rows.
- **DuckDB**: a file's instance closes after its last use so other tools can open it. A read-only transaction gets its own instance with `enable_external_access = false`, or a `SELECT` could read any file or URL. A missing file is refused, never created. A compiled Bun binary reads no `package.json` on disk, so the machine's first-use install of DuckDB's packages writes each one a root `index.js` pointing at its `main`.
- **ClickHouse runs on 21.12+ with no version check**: a new statement or setting must exist there or carry a fallback. It has no transactions.
- `statementQuery` refuses text that leaves a transaction open on every engine: the pool's one connection would carry it.
- **A runner tab's open transaction runs on a session** (`openSession`) outside the pool. Its state comes from `transactionStatus`, never parsing; a `failed` one offers no Commit. Skip the post-run refresh while open (it would wait on the locks). SQL Server sessions send plain batches (`sp_executesql` rejects `@@TRANCOUNT` changes) while the pool keeps `sp_executesql`; the session pool keeps `min: 1` or the reaper closes the transaction.
- **Every executor's `beginTransaction` honours `TransactionSettings`** its engine can spell; ignoring them turns `BEGIN READ ONLY` writable. SQL Server's `BEGIN TRAN` carries neither an isolation level nor an access mode; ClickHouse applies `readonly=2` on every statement of a read-only run. Oracle's `SET TRANSACTION` takes read-only or an isolation level, never both.
- **A multi-user transport passes the caller as `ownerId`** on every transaction call; a `txId` alone never drives another user's transaction.
