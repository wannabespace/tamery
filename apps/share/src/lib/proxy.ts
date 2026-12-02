import { ProxyRpcs } from '@tamery/proxy/rpcs'
import { makeRpcClient } from '@tamery/shared/rpc-client'

export const proxy = makeRpcClient(ProxyRpcs, {
  url: `${import.meta.env.VITE_PUBLIC_PROXY_URL}/rpc`,
})
