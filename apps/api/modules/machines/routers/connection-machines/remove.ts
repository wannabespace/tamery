import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionMachines } from '../../connection-machines'
import type { RemovePayload } from '../../rpcs'
import { publisher } from './events'

export const remove = Effect.fn('connectionMachines.remove')(function* remove({
  id,
}: typeof RemovePayload.Type) {
  const { user } = yield* CurrentSession
  const connectionMachines = yield* ConnectionMachines
  yield* connectionMachines.remove(user.id, id)

  const events = yield* publisher
  events.publish(user.id, { key: id, type: 'delete' })
})
