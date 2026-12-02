import { Schema } from 'effect'

export const SyncPayload = Schema.Array(
  Schema.Struct({
    id: Schema.String.check(Schema.isUUID(7)),
    updatedAt: Schema.Date,
  })
)
