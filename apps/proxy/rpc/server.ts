import type { QueryServices } from '@tamery/connection/queries/executors'
import type { Context } from 'effect'
import { Layer } from 'effect'
import { HttpRouter } from 'effect/http'
import { RpcSerialization, RpcServer } from 'effect/rpc'

import type { ApiClient } from '../api-client'
import { proxyHandlers } from '../handlers'
import { ProxyRpcs } from '../rpcs'
import type { ShareRows } from '../share-rows'
import { middlewareLayer } from './middleware-live'

export const makeRpcHandler = (
  services: Context.Context<ApiClient | QueryServices | ShareRows>
) =>
  HttpRouter.toWebHandler(
    RpcServer.layerHttp({
      group: ProxyRpcs,
      // WARN(contract): A fatal defect fails every call in the batch as `RpcClientError`, which the app reads as the proxy being unreachable.
      disableFatalDefects: true,
      path: '/rpc',
      protocol: 'http',
    }).pipe(
      Layer.provide([
        proxyHandlers,
        middlewareLayer,
        RpcSerialization.layerNdjson,
      ]),
      Layer.provide(Layer.succeedContext(services))
    ),
    { disableLogger: true }
  )
