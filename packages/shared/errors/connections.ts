import { Schema } from 'effect'

import { withMessage } from './http'

const NOT_EDITOR_MESSAGES = {
  add: 'Only editors can add connections to this workspace.',
  move: 'You can only move a connection to a workspace you can edit.',
  remove: 'Only editors can remove connections.',
} as const

export class ConnectionNotFound extends Schema.TaggedError<ConnectionNotFound>()(
  'ConnectionNotFound',
  withMessage('Connection not found'),
  { httpApiStatus: 404 }
) {}

export class ConnectionResourceNotFound extends Schema.TaggedError<ConnectionResourceNotFound>()(
  'ConnectionResourceNotFound',
  withMessage('Connection resource not found'),
  { httpApiStatus: 404 }
) {}

export class NotWorkspaceEditor extends Schema.TaggedError<NotWorkspaceEditor>()(
  'NotWorkspaceEditor',
  { message: Schema.String },
  { httpApiStatus: 403 }
) {
  static of(action: keyof typeof NOT_EDITOR_MESSAGES) {
    return new NotWorkspaceEditor({ message: NOT_EDITOR_MESSAGES[action] })
  }
}

export class NotMachineOwner extends Schema.TaggedError<NotMachineOwner>()(
  'NotMachineOwner',
  withMessage(
    'Only the owner of the computer it runs through can let teammates use it.'
  ),
  { httpApiStatus: 403 }
) {}
