import { NotFound } from '@tamery/shared/errors/http'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionMachines } from '../../connection-machines'
import type { ConnectionMachinesUpdatePayload } from '../../rpcs'
import { publisher } from './events'

export const update = Effect.fn('connectionMachines.update')(function* update(
  input: typeof ConnectionMachinesUpdatePayload.Type
) {
  const { user } = yield* CurrentSession
  const connectionMachines = yield* ConnectionMachines
  const updated = yield* connectionMachines.update(user.id, {
    id: input.id,
    machineId:
      input.machineId === TAMERY_CLOUD
        ? TAMERY_CLOUD
        : machineIdSchema.parse(input.machineId),
  })

  if (!updated) {
    return yield* new NotFound({ message: 'Machine not found' })
  }

  const events = yield* publisher
  events.publish(user.id, { type: 'update', value: updated })
  return updated
})
