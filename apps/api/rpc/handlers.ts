import { Layer } from 'effect'

import { aiHandlers } from '~/modules/ai/handlers'
import { contactHandlers } from '~/modules/contact/handlers'
import { mcpServersHandlers } from '~/modules/mcp-servers/handlers'
import { safeStorageHandlers } from '~/modules/safe-storage/handlers'

export const handlersLayer = Layer.mergeAll(
  aiHandlers,
  contactHandlers,
  mcpServersHandlers,
  safeStorageHandlers
)
