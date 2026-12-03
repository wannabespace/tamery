import { Effect } from 'effect'

import { Releases } from '../releases'
import { ReleaseAnnouncementRpcs } from '../rpcs'

export const listReleasesHandler = ReleaseAnnouncementRpcs.toLayerHandler(
  'ListReleases',
  Effect.gen(function* makeListReleases() {
    const releases = yield* Releases
    return () => releases.list
  })
)
