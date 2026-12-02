import { Layer } from 'effect'
import { HttpRouter } from 'effect/http'
import { RpcSerialization, RpcServer } from 'effect/rpc'

import { handlersLayer } from '~/rpc/handlers'
import { services } from '~/runtime'

import { ApiRpcs } from '../rpcs'
import { middlewareLayer } from './middleware-live'

export const rpc = HttpRouter.toWebHandler(
  RpcServer.layerHttp({ group: ApiRpcs, path: '/rpc', protocol: 'http' }).pipe(
    Layer.provide([
      handlersLayer,
      middlewareLayer,
      RpcSerialization.layerNdjson,
    ]),
    Layer.provide(Layer.succeedContext(services))
  ),
  { disableLogger: true }
)
