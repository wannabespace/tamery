import { createEvents } from '~/rpc/sync'

import { publisher } from '../../publisher'

export const events = createEvents(publisher)
