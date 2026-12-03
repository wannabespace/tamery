import { ApiRpcs } from '@tamery/api/rpcs'
import { RPC_PATH } from '@tamery/shared/ports'
import { makeRpcClient } from '@tamery/shared/rpc-client'

import { handleError, handleUpdateRequired } from '~/utils/error'

import { bearerToken } from './auth'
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
