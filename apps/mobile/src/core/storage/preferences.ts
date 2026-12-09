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

export const sessionUser = persistedStore(
  'session-user',
  Schema.NullOr(SessionUser),
  null
)
