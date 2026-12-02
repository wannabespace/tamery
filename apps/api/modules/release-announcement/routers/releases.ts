import { Effect } from 'effect'

import { Releases } from '../releases'

export const releases = Effect.fn(function* releases() {
  return yield* Effect.andThen(Releases, (service) => service.list)
})
