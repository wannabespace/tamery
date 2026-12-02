import { Layer } from 'effect'

import { contactHandlers } from '~/modules/contact/handlers'

export const handlersLayer = Layer.mergeAll(contactHandlers)
