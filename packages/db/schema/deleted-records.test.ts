import { expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'

import { z } from 'zod'

const MIGRATIONS = new URL('../migrations/', import.meta.url)
const KEEP_DELETED_RECORD_TRIGGER =
  /CREATE TRIGGER "keep_deleted_record" AFTER DELETE ON "(?<table>\w+)"/gu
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

const snapshot = z.object({
  ddl: z.array(z.object({ entityType: z.string(), name: z.string() })),
})

test('every table keeps its deleted rows or is listed as left out', async () => {
  const migrations = readdirSync(MIGRATIONS).toSorted()
  const latest = snapshot.parse(
    await Bun.file(
      new URL(`${migrations.at(-1)}/snapshot.json`, MIGRATIONS)
    ).json()
  )
  const sql = await Promise.all(
    migrations.map((migration) =>
      Bun.file(new URL(`${migration}/migration.sql`, MIGRATIONS)).text()
    )
  )
  const tables = latest.ddl
    .filter(({ entityType }) => entityType === 'tables')
    .map(({ name }) => name)
  const kept = Array.from(
    sql.join('\n').matchAll(KEEP_DELETED_RECORD_TRIGGER),
    (match) => match.groups?.table
  ).filter((table) => table !== undefined && tables.includes(table))

  expect([...kept, ...TABLES_NOT_KEPT].toSorted()).toEqual(tables.toSorted())
})
