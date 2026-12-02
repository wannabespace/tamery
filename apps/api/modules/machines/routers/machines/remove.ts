import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Machines } from '../../machines'
import type { RemovePayload } from '../../rpcs'
import { publisher } from './events'

export const remove = Effect.fn('machines.remove')(function* remove({
  id,
}: typeof RemovePayload.Type) {
  const { user } = yield* CurrentSession
  const machines = yield* Machines
  yield* machines.remove(user.id, id)

  const events = yield* publisher
  events.publish(user.id, { key: id, type: 'delete' })
})
