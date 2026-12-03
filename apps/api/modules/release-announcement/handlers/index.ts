import { Layer } from 'effect'

import { listReleasesHandler } from './list-releases'

export const releaseAnnouncementHandlers = Layer.mergeAll(listReleasesHandler)
