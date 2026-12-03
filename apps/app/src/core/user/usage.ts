import type { RpcOutputs } from '~/lib/rpc'
import { rpc } from '~/lib/rpc'

import { permix } from './permissions'

export const usageQueryOptions = rpc.usage.get.queryOptions()

export const isCompletionLimitReached = (
  usage: RpcOutputs['usage']['get'] | null
) =>
  !!usage?.complete &&
  !permix.check('ai.query.completeUnlimited') &&
  usage.complete.used >= usage.complete.max &&
  Date.now() < usage.complete.resetAt.getTime()
