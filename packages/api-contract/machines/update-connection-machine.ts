import { NotFound } from '@tamery/shared/errors/http'
import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { ConnectionMachine } from './schemas'

export const UpdateConnectionMachine = makeRpc('UpdateConnectionMachine', {
  error: NotFound,
  payload: {
    id: Uuid7,
    machineId: Schema.Union([Schema.Literal(TAMERY_CLOUD), Uuid7]),
  },
  success: ConnectionMachine,
}).middleware(Auth)
