import { NotFound } from '@tamery/shared/errors/http'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionMachines } from '../../connection-machines'
import type { ConnectionMachinesCreatePayload } from '../../rpcs'
import { publisher } from './events'

export const create = Effect.fn('connectionMachines.create')(function* create(
  input: typeof ConnectionMachinesCreatePayload.Type
) {
  const { user } = yield* CurrentSession
  const connectionMachines = yield* ConnectionMachines
  const row = yield* connectionMachines.create(user.id, {
    ...input,
    machineId:
      input.machineId === TAMERY_CLOUD
        ? TAMERY_CLOUD
        : machineIdSchema.parse(input.machineId),
  })

  if (!row) {
    return yield* new NotFound({ message: 'Connection or machine not found' })
  }

  const events = yield* publisher
  events.publish(user.id, {
    type:
      row.createdAt.getTime() === row.updatedAt.getTime() ? 'insert' : 'update',
    value: row,
  })

  return row
})
