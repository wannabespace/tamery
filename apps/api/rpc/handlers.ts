import { Layer } from 'effect'

import { connectionsHandlers } from '~/modules/connections/handlers'
import { contactHandlers } from '~/modules/contact/handlers'
import { queriesHandlers } from '~/modules/queries/handlers'

export const handlersLayer = Layer.mergeAll(
  connectionsHandlers,
  contactHandlers,
  queriesHandlers
)
