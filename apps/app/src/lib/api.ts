import { createEffectClient } from '@orpc/effect'
import { Effect, Stream } from 'effect'

import { apiClient } from './orpc'

export const api = createEffectClient(apiClient)

export const eventStream = <A, E>(events: Effect.Effect<AsyncIterable<A>, E>) =>
  Stream.unwrap(
    events.pipe(
      Effect.map((iterator) =>
        Stream.fromAsyncIterable(iterator, (cause) => cause)
      )
    )
  )
