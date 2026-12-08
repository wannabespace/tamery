import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Context, Effect, Layer } from 'effect'
import type { RpcClientError } from 'effect/rpc'
import { RpcClient } from 'effect/rpc'

import { handleUpdateRequired } from '~/utils/error'

import { bearerToken } from '../auth/auth'
import { apiUrl } from './urls'

export type Api = RpcClient.FromGroup<
  typeof ApiRpcs,
  RpcClientError.RpcClientError
>

export class ApiClient extends Context.Service<ApiClient, Api>()(
  'app/ApiClient'
) {
  static readonly layer = Layer.effect(this, RpcClient.make(ApiRpcs)).pipe(
    Layer.provide(
      rpcProtocol({
        headers: Effect.promise(async () => ({
          Authorization: bearerToken.get()
            ? `Bearer ${bearerToken.get()}`
            : undefined,
          ...(window.electron && {
            'x-desktop': 'true',
            'x-desktop-version': await window.electron.versions.app(),
          }),
        })),
        onUpdateRequired: handleUpdateRequired,
        requestInit: { credentials: 'include' },
        url: `${apiUrl}${RPC_PATH}`,
        version: import.meta.env.VITE_APP_VERSION,
      })
    )
  )
}
