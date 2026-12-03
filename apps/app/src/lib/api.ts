import { ApiRpcs } from '@tamery/api/rpcs'
import { RPC_PATH } from '@tamery/shared/ports'
import { makeRpcClient, toFlatClient } from '@tamery/shared/rpc-client'
import { Effect, Layer } from 'effect'
import { AtomRpc } from 'effect/reactivity'

import { handleError, handleUpdateRequired } from '~/utils/error'

import { bearerToken } from './auth'
import { atomRuntime } from './runtime'
import { apiUrl } from './urls'

export const api = makeRpcClient(ApiRpcs, {
  headers: async () => ({
    Authorization: bearerToken.get()
      ? `Bearer ${bearerToken.get()}`
      : undefined,
    ...(window.electron
      ? {
          'x-desktop': 'true',
          'x-desktop-version': await window.electron.versions.app(),
        }
      : { 'x-app-version': import.meta.env.VITE_APP_VERSION }),
  }),
  onFailure: handleError,
  onUpdateRequired: handleUpdateRequired,
  requestInit: { credentials: 'include' },
  url: `${apiUrl}${RPC_PATH}`,
})

export class Api extends AtomRpc.Service<Api>()('app/Api', {
  group: ApiRpcs,
  makeEffect: Effect.succeed(toFlatClient(api)),
  protocol: Layer.empty,
  runtime: atomRuntime,
}) {}
