import { Effect } from 'effect'

import { LegacyPublisher as Publisher } from '~/platform/legacy-publisher'

export const codeChallengePublisher = Publisher.pipe(
  Effect.map((publisher) =>
    publisher<{ ready: boolean }>('orpc:publisher:code-challenge:')
  )
)
