import { env } from '@tamery/db/env'
import { chats, copies, deletedRecords } from '@tamery/db/schema'
import { resolveKeyring } from '@tamery/db/utils'
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

const BATCH_SIZE = 500
const keyring = resolveKeyring(env.ENCRYPTION_SECRET)

interface TitleSource {
  select: () => SQL
  update: (row: { encrypted: string; id: string; title: string }) => SQL
}

const encryptBatch = Effect.fn(function* encryptBatch(
  source: TitleSource
): Effect.fn.Return<void, never, Db> {
  const db = yield* Db
  const { rows } = yield* db.execute<{ id: string; title: string }>(
    source.select()
  )
  if (rows.length === 0) {
    return
  }
  // WARN(engine): One update at a time: the pool's 10 s wait for a free client fails a queue of hundreds.
  yield* Effect.forEach(
    rows,
    (row) =>
      db.execute(
        source.update({ ...row, encrypted: keyring.encrypt(row.title) })
      ),
    { concurrency: 1 }
  )
  yield* encryptBatch(source)
})

// WARN(race): Must run before the API serves, because the ORM reads only `encrypted_title`.
export const encryptChatTitles = Effect.andThen(
  encryptBatch({
    select: () =>
      sql`select id, title from chats where title is not null limit ${BATCH_SIZE}`,
    update: (row) =>
      sql`update chats set encrypted_title = coalesce(encrypted_title, ${row.encrypted}), title = null where id = ${row.id} and title = ${row.title}`,
  }),
  encryptBatch({
    select: () =>
      sql`select ${deletedRecords.recordId} as id, ${deletedRecords.data} ->> 'title' as title from ${deletedRecords} where ${copies.of(chats)} and ${deletedRecords.data} ->> 'title' is not null limit ${BATCH_SIZE}`,
    update: (row) =>
      sql`update ${deletedRecords} set data = (data - 'title') || jsonb_build_object('encrypted_title', coalesce(data ->> 'encrypted_title', ${row.encrypted}::text)) where ${copies.of(chats)} and ${deletedRecords.recordId} = ${row.id} and data ->> 'title' = ${row.title}`,
  })
)
