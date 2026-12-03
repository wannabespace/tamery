import { Effect, Schema } from 'effect'

import { Machines } from '~/modules/machines/machines'
import { authMiddleware, orpc } from '~/orpc'

import { publisher } from './events'

const url = Schema.String.check(
  Schema.makeFilter((value: string) => URL.canParse(value), {
    expected: 'a URL',
  })
)

export const register = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      id: Schema.String.check(Schema.isUUID(7)),
      name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
      urls: Schema.mutable(Schema.Array(url)).check(Schema.isMaxLength(4)),
    })
  )
  .errors({
    CONFLICT: { message: 'This machine is registered to another account.' },
  })
  .effect(function* registerHandler({ context, errors, input }) {
    const machines = yield* Machines
    const row = yield* machines.register(context.user.id, input)

    if (!row) {
      return yield* Effect.fail(errors.CONFLICT())
    }

    const events = yield* publisher
    events.publish(context.user.id, {
      type:
        row.createdAt.getTime() === row.updatedAt.getTime()
          ? 'insert'
          : 'update',
      value: row,
    })
  })
