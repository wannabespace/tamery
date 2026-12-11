import { Schema } from 'effect'

import { persistedStore } from './persisted-store'

export const SessionUser = Schema.Struct({
  email: Schema.String,
  id: Schema.String,
  name: Schema.String,
})

export const activeWorkspaceId = persistedStore(
  'active-workspace-id',
  Schema.NullOr(Schema.String),
  null
)

export const analyticsEnabled = persistedStore(
  'analytics-enabled',
  Schema.Boolean,
  true
)

/** WARN(security): True only once this sign-in synced Runs on in full: until then an empty list is not proof that a connection runs on the phone. */
export const runsOnSynced = persistedStore(
  'runs-on-synced',
  Schema.Boolean,
  false
)

export const sessionUser = persistedStore(
  'session-user',
  Schema.NullOr(SessionUser),
  null
)
