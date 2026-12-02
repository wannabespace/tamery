import { Layer } from 'effect'

import { aiHandlers } from '~/modules/ai/handlers'
import { connectionsHandlers } from '~/modules/connections/handlers'
import { contactHandlers } from '~/modules/contact/handlers'
import { mcpServersHandlers } from '~/modules/mcp-servers/handlers'
import { queriesHandlers } from '~/modules/queries/handlers'
import { safeStorageHandlers } from '~/modules/safe-storage/handlers'

export const handlersLayer = Layer.mergeAll(
  aiHandlers,
  connectionsHandlers,
  contactHandlers,
  mcpServersHandlers,
  queriesHandlers,
  safeStorageHandlers
)
