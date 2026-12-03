import { Effect } from 'effect'

import { Releases } from './releases'
import { ReleaseAnnouncementRpcs } from './rpcs'

export const releaseAnnouncementHandlers = ReleaseAnnouncementRpcs.toLayer(
  Effect.gen(function* makeReleaseAnnouncementHandlers() {
    const releases = yield* Releases

    return ReleaseAnnouncementRpcs.of({ ListReleases: () => releases.list })
  })
)
