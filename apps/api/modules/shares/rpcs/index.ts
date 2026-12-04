import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { ListShares } from './list-shares'
import { RemoveShare } from './remove-share'
import { ReportShare } from './report-share'
import { ResolveConnectionString } from './resolve-connection-string'
import { ResolveShare } from './resolve-share'
import { SaveShare } from './save-share'

export const SharesRpcs = RpcGroup.make(
  ResolveConnectionString,
  ReportShare,
  ResolveShare,
  ListShares,
  RemoveShare,
  SaveShare
).middleware(RequestLog)
