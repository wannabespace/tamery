import { NotFound } from '@tamery/shared/errors/http'
import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid } from '../../../rpc/schemas'
import { ConnectionMachine } from './schemas'

export const CreateConnectionMachine = Rpc.make('CreateConnectionMachine', {
  defect: RpcDefect,
  error: NotFound,
  payload: {
    connectionId: Uuid,
    id: Schema.optionalKey(Uuid),
    machineId: Schema.Union([Schema.Literal(TAMERY_CLOUD), Uuid]),
  },
  success: ConnectionMachine,
}).middleware(Auth)
