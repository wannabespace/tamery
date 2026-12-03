import { Layer } from 'effect'

import { accountHandlers } from '~/modules/account/handlers'
import { aiHandlers } from '~/modules/ai/handlers'
import { bannerHandlers } from '~/modules/banner/handlers'
import { billingHandlers } from '~/modules/billing/handlers'
import { contactHandlers } from '~/modules/contact/handlers'
import { mcpServersHandlers } from '~/modules/mcp-servers/handlers'
import { releaseAnnouncementHandlers } from '~/modules/release-announcement/handlers'
import { safeStorageHandlers } from '~/modules/safe-storage/handlers'

export const handlersLayer = Layer.mergeAll(
  accountHandlers,
  aiHandlers,
  bannerHandlers,
  billingHandlers,
  contactHandlers,
  mcpServersHandlers,
  releaseAnnouncementHandlers,
  safeStorageHandlers
)
