import type { ORPCOutputs } from '~/lib/orpc'
import { orpc } from '~/lib/orpc'

import { permix } from './permissions'

export const usageQueryOptions = orpc.usage.get.queryOptions()

export const isCompletionLimitReached = (
  usage: ORPCOutputs['usage']['get'] | null
) =>
  !!usage?.complete &&
  !permix.check('ai.query.completeUnlimited') &&
  usage.complete.used >= usage.complete.max &&
  Date.now() < usage.complete.resetAt.getTime()
