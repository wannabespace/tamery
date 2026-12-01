import { Effect } from 'effect'

import { Publisher } from '~/platform/publisher'

export const codeChallengePublisher = Publisher.pipe(
  Effect.map((publisher) =>
    publisher<{ ready: boolean }>('orpc:publisher:code-challenge:')
  )
)
