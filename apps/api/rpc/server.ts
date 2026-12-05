import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { heartbeat } from '@tamery/shared/rpc/server'
import { Layer } from 'effect'
import { HttpRouter } from 'effect/http'
import { RpcSerialization, RpcServer } from 'effect/rpc'

import { handlersLayer } from '~/rpc/handlers'
import { services } from '~/runtime'

import { middlewareLayer } from './middleware-live'

export const rpc = HttpRouter.toWebHandler(
  RpcServer.layerHttp({
    // WARN(contract): A fatal defect fails every call in the batch as `RpcClientError`, which clients read as the API being unreachable.
    disableFatalDefects: true,
    group: ApiRpcs,
    path: `${RPC_PATH}/`,
    protocol: 'http',
  }).pipe(
    Layer.provide(heartbeat()),
    Layer.provide([
      handlersLayer,
      middlewareLayer,
      RpcSerialization.layerNdjson,
    ]),
    Layer.provide(Layer.succeedContext(services))
  ),
  { disableLogger: true }
)
