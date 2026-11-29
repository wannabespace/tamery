import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { type } from 'arktype'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { ConnectionMachines } from '../../connection-machines'
import { publisher } from './events'

export const update = orpc
  .use(authMiddleware)
  .input(
    type({
      id: 'string.uuid.v7',
      machineId: machineIdSchema
        .and('string.uuid.v7')
        .or(type.unit(TAMERY_CLOUD)),
    })
  )
  .errors({
    NOT_FOUND: { message: 'Machine not found' },
  })
  .effect(function* updateHandler({ context, errors, input }) {
    const connectionMachines = yield* ConnectionMachines
    const updated = yield* connectionMachines.update(context.user.id, input)

    if (!updated) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    publisher.publish(context.user.id, { type: 'update', value: updated })
    return updated
  })
