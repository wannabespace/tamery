import { query } from './routers/query'
import { check, info, rows, unlock } from './routers/shares'
import { ProxyRpcs } from './rpcs'

export const proxyHandlers = ProxyRpcs.toLayer({
  ...query,
  'shares.check': check,
  'shares.info': info,
  'shares.rows': rows,
  'shares.unlock': unlock,
})
