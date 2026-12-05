import { RPC_PATH } from '@tamery/shared/net/ports'
import { heartbeat } from '@tamery/shared/rpc/server'
import type { Context } from 'effect'
import { Layer } from 'effect'
import { HttpRouter } from 'effect/http'
import { RpcSerialization, RpcServer } from 'effect/rpc'

import type { proxyHandlers } from '../handlers'
import { ProxyRpcs } from '../rpcs'
import { middlewareLayer } from './middleware-live'

export const makeRpcHandler = (
  handlers: Context.Context<Layer.Success<typeof proxyHandlers>>
) =>
  HttpRouter.toWebHandler(
    RpcServer.layerHttp({
      group: ProxyRpcs,
      // WARN(contract): A fatal defect fails every call in the batch as `RpcClientError`, which the app reads as the proxy being unreachable.
      disableFatalDefects: true,
      path: `${RPC_PATH}/`,
      protocol: 'http',
    }).pipe(
      Layer.provide(heartbeat()),
      Layer.provide([middlewareLayer, RpcSerialization.layerNdjson]),
      Layer.provide(Layer.succeedContext(handlers))
    ),
    { disableLogger: true }
  )
