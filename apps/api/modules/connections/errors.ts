import { Schema } from 'effect'

import type { ORPCErrorTable } from '~/platform/orpc-error'

const NOT_EDITOR_MESSAGES = {
  add: 'Only editors can add connections to this workspace.',
  move: 'You can only move a connection to a workspace you can edit.',
  remove: 'Only editors can remove connections.',
} as const

export class ConnectionNotFound extends Schema.TaggedError<ConnectionNotFound>()(
  'ConnectionNotFound',
  {}
) {}

export class ConnectionResourceNotFound extends Schema.TaggedError<ConnectionResourceNotFound>()(
  'ConnectionResourceNotFound',
  {}
) {}

export class ConnectionStringUndecryptable extends Schema.TaggedError<ConnectionStringUndecryptable>()(
  'ConnectionStringUndecryptable',
  {}
) {}

export class NotWorkspaceEditor extends Schema.TaggedError<NotWorkspaceEditor>()(
  'NotWorkspaceEditor',
  { action: Schema.Literals(['add', 'move', 'remove'] as const) }
) {}

export class SchemaNoteNotFound extends Schema.TaggedError<SchemaNoteNotFound>()(
  'SchemaNoteNotFound',
  {}
) {}

export const connectionsErrors = {
  ConnectionNotFound: () => ({
    code: 'NOT_FOUND',
    message: 'Connection not found',
  }),
  ConnectionResourceNotFound: () => ({
    code: 'NOT_FOUND',
    message: 'Connection resource not found',
  }),
  ConnectionStringUndecryptable: () => ({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Failed to decrypt connection string',
  }),
  NotWorkspaceEditor: ({ action }: NotWorkspaceEditor) => ({
    code: 'FORBIDDEN',
    message: NOT_EDITOR_MESSAGES[action],
  }),
  SchemaNoteNotFound: () => ({ code: 'NOT_FOUND', message: 'Note not found' }),
} satisfies ORPCErrorTable
