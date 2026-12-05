import { NotFound } from '@tamery/shared/errors/http'
import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { ConnectionMachine } from './schemas'

export const CreateConnectionMachine = Rpc.make('CreateConnectionMachine', {
  defect: RpcDefect,
  error: NotFound,
  payload: {
    connectionId: Uuid,
    id: Schema.optional(Uuid),
    machineId: Schema.Union([Schema.Literal(TAMERY_CLOUD), Uuid]),
  },
  success: ConnectionMachine,
}).middleware(Auth)
