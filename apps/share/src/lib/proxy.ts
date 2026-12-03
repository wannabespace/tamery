import { ProxyRpcs } from '@tamery/proxy/rpcs'
import { RPC_PATH } from '@tamery/shared/ports'
import { makeRpcClient } from '@tamery/shared/rpc-client'

export const proxy = makeRpcClient(ProxyRpcs, {
  url: `${import.meta.env.VITE_PUBLIC_PROXY_URL}${RPC_PATH}`,
})
