import { Layer } from 'effect'

import { accountHandlers } from '~/modules/account/handlers'
import { bannerHandlers } from '~/modules/banner/handlers'
import { billingHandlers } from '~/modules/billing/handlers'
import { contactHandlers } from '~/modules/contact/handlers'
import { releaseAnnouncementHandlers } from '~/modules/release-announcement/handlers'

export const handlersLayer = Layer.mergeAll(
  accountHandlers,
  bannerHandlers,
  billingHandlers,
  contactHandlers,
  releaseAnnouncementHandlers
)
