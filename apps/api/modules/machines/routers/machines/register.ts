import { Conflict } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Machines } from '../../machines'
import type { MachinesRegisterPayload } from '../../rpcs'
import { publisher } from './events'

export const register = Effect.fn('machines.register')(function* register(
  input: typeof MachinesRegisterPayload.Type
) {
  const { user } = yield* CurrentSession
  const machines = yield* Machines
  const row = yield* machines.register(user.id, input)

  if (!row) {
    return yield* new Conflict({
      message: 'This machine is registered to another account.',
    })
  }

  const events = yield* publisher
  events.publish(user.id, {
    type:
      row.createdAt.getTime() === row.updatedAt.getTime() ? 'insert' : 'update',
    value: row,
  })
})
