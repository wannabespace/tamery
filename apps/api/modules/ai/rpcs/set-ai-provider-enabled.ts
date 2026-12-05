import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const SetAiProviderEnabled = Rpc.make('SetAiProviderEnabled', {
  defect: RpcDefect,
  payload: { enabled: Schema.Boolean, id: Uuid7 },
}).middleware(Auth)
