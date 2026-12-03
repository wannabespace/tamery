import { connectionMachinesInsertSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { ConnectionMachines } from '~/modules/machines/connection-machines'
import { authMiddleware, orpc } from '~/orpc'

import { publisher } from './events'

export const create = orpc
  .use(authMiddleware)
  .input(
    connectionMachinesInsertSchema.omit({
      createdAt: true,
      updatedAt: true,
      userId: true,
    })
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

    const events = yield* publisher
    events.publish(context.user.id, {
      type:
        row.createdAt.getTime() === row.updatedAt.getTime()
          ? 'insert'
          : 'update',
      value: row,
    })

    return row
  })
