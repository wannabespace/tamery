import { ReleaseAnnouncementRpcs } from '@tamery/api-contract/release-announcement'
import { Effect } from 'effect'

import { Releases } from '../releases'

export const listReleasesHandler = ReleaseAnnouncementRpcs.toLayerHandler(
  'ListReleases',
  Effect.gen(function* makeListReleases() {
    const releases = yield* Releases
    return () => releases.list
  })
)
