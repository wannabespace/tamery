import { workspaceEncryptionKeys } from '@tamery/db/schema'
import { decrypt } from '@tamery/shared/crypto-node'
import { eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'
import { nanoid } from 'nanoid'

import { Db } from '~/platform/db'

const selectSecret = (db: Db['Service'], workspaceId: string) =>
  db
    .select({ secret: workspaceEncryptionKeys.secret })
    .from(workspaceEncryptionKeys)
    .where(eq(workspaceEncryptionKeys.workspaceId, workspaceId))
    .limit(1)

const make = Effect.gen(function* makeEncryptionKeys() {
  const db = yield* Db

  const toSecret = Effect.fn(function* toSecret(
    [row]: { secret: string }[],
    workspaceId: string
  ) {
    if (!row) {
      return yield* Effect.die(
        new Error(`No encryption key for workspace ${workspaceId}`)
      )
    }
    return row.secret
  })

  return {
    create: (workspaceId: string) =>
      db
        .insert(workspaceEncryptionKeys)
        .values({ secret: nanoid(), workspaceId }),
    decrypt: Effect.fn(function* decryptWithKey({
      encryptedText,
      workspaceId,
    }: {
      encryptedText: string
      workspaceId: string
    }) {
      const rows = yield* selectSecret(db, workspaceId)
      const secret = yield* toSecret(rows, workspaceId)
      return decrypt({ encryptedText, secret })
    }),
    // WARN(race): Lock the connection rows first: rotation locks rows, then the key, and the other order deadlocks.
    getLocked: Effect.fn(function* getLocked(workspaceId: string) {
      const rows = yield* selectSecret(db, workspaceId).for('share')
      return yield* toSecret(rows, workspaceId)
    }),
  }
})

export class EncryptionKeys extends Context.Service<
  EncryptionKeys,
  Effect.Success<typeof make>
>()('workspaces/EncryptionKeys') {
  static readonly layer = Layer.effect(this, make)
}
