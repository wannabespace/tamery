import { Schema } from 'effect'

export const McpServerStatus = Schema.Literals([
  'ready',
  'sign-in',
  'unreachable',
])

export const McpServerRefresh = {
  authorizationUrl: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
  status: McpServerStatus,
}
