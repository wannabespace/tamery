import { releases } from './routers/releases'
import { ReleaseAnnouncementRpcs } from './rpcs'

export const releaseAnnouncementHandlers = ReleaseAnnouncementRpcs.toLayer({
  releases,
})
