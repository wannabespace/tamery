import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Rpc, RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../rpc/middleware'
import type { releases } from './routers/releases'

export const ReleaseAnnouncementRpcs = RpcGroup.make(
  Rpc.make('releases', {
    success: Output<Handled<typeof releases>>(),
  })
).middleware(RequestLog)
