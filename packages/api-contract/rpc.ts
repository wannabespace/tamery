import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

interface WithRpcDefect extends Rpc.Custom {
  readonly out: Rpc.Custom.Out<this['success'], this['error']>
}

export const makeRpc = Rpc.custom<WithRpcDefect>(({ error, success }) => ({
  defect: RpcDefect,
  error,
  success,
}))
