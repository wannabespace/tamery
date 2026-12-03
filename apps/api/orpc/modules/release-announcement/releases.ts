import { ReleaseAnnouncementRpcs } from '~/modules/release-announcement/rpcs'
import { legacyCall, logMiddleware, orpc } from '~/orpc'

export const releases = orpc
  .use(logMiddleware)
  .effect(function* releasesHandler() {
    const handler = yield* ReleaseAnnouncementRpcs.accessHandler('ListReleases')
    return yield* handler(undefined, legacyCall)
  })
