import { NotFound } from '@tamery/shared/errors/http'
import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { ConnectionMachine } from './schemas'

export const CreateConnectionMachine = makeRpc('CreateConnectionMachine', {
  error: NotFound,
  payload: {
    connectionId: Uuid,
    id: Schema.optional(Uuid),
    machineId: Schema.Union([Schema.Literal(TAMERY_CLOUD), Uuid]),
  },
  success: ConnectionMachine,
}).middleware(Auth)
