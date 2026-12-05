import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../middleware'
import { ListReleases } from './list-releases'

export const ReleaseAnnouncementRpcs =
  RpcGroup.make(ListReleases).middleware(RequestLog)
