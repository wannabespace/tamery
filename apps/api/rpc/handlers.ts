import { Layer } from 'effect'

import { chatHandlers } from '~/modules/chat/handlers'
import { contactHandlers } from '~/modules/contact/handlers'

export const handlersLayer = Layer.mergeAll(chatHandlers, contactHandlers)
