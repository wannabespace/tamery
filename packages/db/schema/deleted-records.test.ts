import { expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'

const MIGRATIONS = new URL('../migrations/', import.meta.url)
const KEEP_DELETED_RECORD_TRIGGER =
  /CREATE TRIGGER "keep_deleted_record" AFTER DELETE ON "(?<table>\w+)"/gu
const TABLE_CHANGE =
  /CREATE TABLE "(?<created>\w+)"|DROP TABLE "(?<dropped>\w+)"|ALTER TABLE "(?<from>\w+)" RENAME TO "(?<to>\w+)"/gu
const TABLES_NOT_KEPT = [
  'accounts',
  'ai_keys',
  'ai_memories',
  'ai_providers',
  'ai_usage',
  'credit_accounts',
  'credit_top_ups',
  'deleted_records',
  'early_access',
  'invitations',
  'mcp_servers',
  'passkeys',
  'safe_entries',
  'sessions',
  'subscription_seats',
  'subscriptions',
  'two_factors',
  'verifications',
]

// WARN(contract): drizzle-kit 1.0 snapshots hold diffs, not the schema, so the tables come from replaying the migrations.
test('every table keeps its deleted rows or is listed as left out', async () => {
  const migrations = await Promise.all(
    readdirSync(MIGRATIONS)
      .toSorted()
      .map((migration) =>
        Bun.file(new URL(`${migration}/migration.sql`, MIGRATIONS)).text()
      )
  )
  const sql = migrations.join('\n')
  const tables = new Set<string>()
  for (const { groups } of sql.matchAll(TABLE_CHANGE)) {
    if (groups?.created) {
      tables.add(groups.created)
    }
    tables.delete(groups?.dropped ?? groups?.from ?? '')
    if (groups?.to) {
      tables.add(groups.to)
    }
  }
  const kept = Array.from(
    sql.matchAll(KEEP_DELETED_RECORD_TRIGGER),
    (match) => match.groups?.table
  ).filter((table) => table !== undefined && tables.has(table))

  expect([...kept, ...TABLES_NOT_KEPT].toSorted()).toEqual(
    [...tables].toSorted()
  )
})
