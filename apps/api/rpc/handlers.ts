import { Layer } from 'effect'

import { accountHandlers } from '~/modules/account/handlers'
import { billingHandlers } from '~/modules/billing/handlers'
import { contactHandlers } from '~/modules/contact/handlers'
import { releaseAnnouncementHandlers } from '~/modules/release-announcement/handlers'
import { safeStorageHandlers } from '~/modules/safe-storage/handlers'

export const handlersLayer = Layer.mergeAll(
  accountHandlers,
  billingHandlers,
  contactHandlers,
  releaseAnnouncementHandlers,
  safeStorageHandlers
)
