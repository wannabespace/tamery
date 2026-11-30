import { Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { ConnectionMachines } from '../../connection-machines'
import { publisher } from './events'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* removeHandler({ context, input: { id } }) {
    const connectionMachines = yield* ConnectionMachines
    yield* connectionMachines.remove(context.user.id, id)

    const events = yield* publisher
    events.publish(context.user.id, { key: id, type: 'delete' })
  })
