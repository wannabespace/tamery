import { Layer } from 'effect'

import { accountHandlers } from '~/modules/account/handlers'
import { aiHandlers } from '~/modules/ai/handlers'
import { bannerHandlers } from '~/modules/banner/handlers'
import { billingHandlers } from '~/modules/billing/handlers'
import { chatHandlers } from '~/modules/chat/handlers'
import { connectionsHandlers } from '~/modules/connections/handlers'
import { contactHandlers } from '~/modules/contact/handlers'
import { machinesHandlers } from '~/modules/machines/handlers'
import { mcpServersHandlers } from '~/modules/mcp-servers/handlers'
import { queriesHandlers } from '~/modules/queries/handlers'
import { releaseAnnouncementHandlers } from '~/modules/release-announcement/handlers'
import { safeStorageHandlers } from '~/modules/safe-storage/handlers'
import { sharesHandlers } from '~/modules/shares/handlers'
import { workspacesHandlers } from '~/modules/workspaces/handlers'

export const handlersLayer = Layer.mergeAll(
  accountHandlers,
  aiHandlers,
  bannerHandlers,
  billingHandlers,
  chatHandlers,
  connectionsHandlers,
  contactHandlers,
  machinesHandlers,
  mcpServersHandlers,
  queriesHandlers,
  releaseAnnouncementHandlers,
  safeStorageHandlers,
  sharesHandlers,
  workspacesHandlers
)
