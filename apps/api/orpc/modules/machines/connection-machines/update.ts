import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { Effect } from 'effect'
import { z } from 'zod'

import { ConnectionMachines } from '~/modules/machines/connection-machines'
import { authMiddleware, orpc } from '~/orpc'

import { publisher } from './events'

export const update = orpc
  .use(authMiddleware)
  .input(
    z.object({
      id: z.uuidv7(),
      machineId: z.union([
        z.literal(TAMERY_CLOUD),
        z.uuidv7().pipe(machineIdSchema),
      ]),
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

    const events = yield* publisher
    events.publish(context.user.id, { type: 'update', value: updated })
    return updated
  })
