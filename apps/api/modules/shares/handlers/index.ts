import { Layer } from 'effect'

import { listSharesHandler } from './list-shares'
import { removeShareHandler } from './remove-share'
import { reportShareHandler } from './report-share'
import { resolveConnectionStringHandler } from './resolve-connection-string'
import { resolveShareHandler } from './resolve-share'
import { saveShareHandler } from './save-share'

export const sharesHandlers = Layer.mergeAll(
  listSharesHandler,
  removeShareHandler,
  reportShareHandler,
  resolveConnectionStringHandler,
  resolveShareHandler,
  saveShareHandler
)
