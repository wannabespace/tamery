import { Schema } from 'effect'

import { withMessage } from './http'

export class McpServerNotPublic extends Schema.TaggedError<McpServerNotPublic>()(
  'McpServerNotPublic',
  withMessage(
    "Tamery's servers reach only a public HTTPS address. Add a server on your computer in the desktop app."
  )
) {
  static readonly status = 400
}

export class McpServersFull extends Schema.TaggedError<McpServersFull>()(
  'McpServersFull',
  withMessage(
    'Your list holds as many MCP servers as it can. Remove one first.'
  )
) {
  static readonly status = 409
}
