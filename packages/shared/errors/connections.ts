import { error } from '@orpc/contract'

const NOT_EDITOR_MESSAGES = {
  add: 'Only editors can add connections to this workspace.',
  move: 'You can only move a connection to a workspace you can edit.',
  remove: 'Only editors can remove connections.',
} as const

export class ConnectionNotFound extends error('NOT_FOUND', {
  message: 'Connection not found',
}) {
  static readonly status = 404
}

export class ConnectionResourceNotFound extends error('NOT_FOUND', {
  message: 'Connection resource not found',
}) {
  static readonly status = 404
}

export class ConnectionStringUndecryptable extends error(
  'INTERNAL_SERVER_ERROR',
  { message: 'Failed to decrypt connection string' }
) {
  static readonly status = 500
}

export class NotWorkspaceEditor extends error('FORBIDDEN') {
  static readonly status = 403

  constructor(action: keyof typeof NOT_EDITOR_MESSAGES) {
    super({ message: NOT_EDITOR_MESSAGES[action] })
  }
}

export class SchemaNoteNotFound extends error('NOT_FOUND', {
  message: 'Note not found',
}) {
  static readonly status = 404
}
