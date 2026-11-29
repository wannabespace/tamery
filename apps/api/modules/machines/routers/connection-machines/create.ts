import { connectionMachinesInsertSchema } from '@tamery/db/schema'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { type } from 'arktype'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { ConnectionMachines } from '../../connection-machines'
import { publisher } from './events'

export const create = orpc
  .use(authMiddleware)
  .input(
    connectionMachinesInsertSchema
      .omit('userId', 'createdAt', 'updatedAt')
      .merge(
        type({
          machineId: machineIdSchema
            .and('string.uuid')
            .or(type.unit(TAMERY_CLOUD)),
        })
      )
  )
  .errors({
    NOT_FOUND: { message: 'Connection or machine not found' },
  })
  .effect(function* createHandler({ context, errors, input }) {
    const connectionMachines = yield* ConnectionMachines
    const row = yield* connectionMachines.create(context.user.id, input)

    if (!row) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    publisher.publish(context.user.id, {
      type:
        row.createdAt.getTime() === row.updatedAt.getTime()
          ? 'insert'
          : 'update',
      value: row,
    })

    return row
  })
