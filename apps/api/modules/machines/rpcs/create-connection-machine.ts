import { NotFound } from '@tamery/shared/errors/http'
import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const Row = {
  createdAt: Schema.Date,
  id: Schema.String,
  updatedAt: Schema.Date,
  userId: Schema.String,
}

export const ConnectionMachine = Schema.Struct({
  ...Row,
  connectionId: Schema.String,
  machineId: Schema.Union([
    Schema.Literal(TAMERY_CLOUD),
    Schema.String.pipe(
      Schema.refine(
        (id): id is MachineId => machineIdSchema.safeParse(id).success
      )
    ),
  ]),
})

export const CreateConnectionMachine = Rpc.make('CreateConnectionMachine', {
  error: NotFound,
  payload: {
    connectionId: Schema.String.check(Schema.isUUID()),
    id: Schema.optionalKey(Schema.String.check(Schema.isUUID())),
    machineId: Schema.Union([
      Schema.Literal(TAMERY_CLOUD),
      Schema.String.check(Schema.isUUID()),
    ]),
  },
  success: ConnectionMachine,
}).middleware(Auth)
