import { Schema } from 'effect'

import { withMessage } from './http'

const NOT_EDITOR_MESSAGES = {
  add: 'Only editors can add connections to this workspace.',
  move: 'You can only move a connection to a workspace you can edit.',
  remove: 'Only editors can remove connections.',
} as const

export class ConnectionNotFound extends Schema.TaggedError<ConnectionNotFound>()(
  'ConnectionNotFound',
  withMessage('Connection not found')
) {
  static readonly status = 404
}

export class ConnectionResourceNotFound extends Schema.TaggedError<ConnectionResourceNotFound>()(
  'ConnectionResourceNotFound',
  withMessage('Connection resource not found')
) {
  static readonly status = 404
}

export class NotWorkspaceEditor extends Schema.TaggedError<NotWorkspaceEditor>()(
  'NotWorkspaceEditor',
  { message: Schema.String }
) {
  static readonly status = 403

  static of(action: keyof typeof NOT_EDITOR_MESSAGES) {
    return new NotWorkspaceEditor({ message: NOT_EDITOR_MESSAGES[action] })
  }
}

export class SchemaNoteNotFound extends Schema.TaggedError<SchemaNoteNotFound>()(
  'SchemaNoteNotFound',
  withMessage('Note not found')
) {
  static readonly status = 404
}
