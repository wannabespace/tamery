import { Layer } from 'effect'

import { contactHandlers } from '~/modules/contact/handlers'
import { machinesHandlers } from '~/modules/machines/handlers'
import { sharesHandlers } from '~/modules/shares/handlers'
import { workspacesHandlers } from '~/modules/workspaces/handlers'

export const handlersLayer = Layer.mergeAll(
  contactHandlers,
  machinesHandlers,
  sharesHandlers,
  workspacesHandlers
)
