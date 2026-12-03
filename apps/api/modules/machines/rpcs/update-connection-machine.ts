import { NotFound } from '@tamery/shared/errors/http'
import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { ConnectionMachine } from './create-connection-machine'
import { UuidV7 } from './remove-connection-machine'

export const UpdateConnectionMachine = Rpc.make('UpdateConnectionMachine', {
  error: NotFound,
  payload: {
    id: UuidV7,
    machineId: Schema.Union([Schema.Literal(TAMERY_CLOUD), UuidV7]),
  },
  success: ConnectionMachine,
}).middleware(Auth)
