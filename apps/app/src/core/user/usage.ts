import type { GetUsage } from '@tamery/api/modules/billing/rpcs/get-usage'
import type { Rpc } from 'effect/rpc'

import { rpc } from '~/lib/rpc'

import { permix } from './permissions'

export const usageQueryOptions = rpc.GetUsage.queryOptions()

export const isCompletionLimitReached = (
  usage: Rpc.Success<typeof GetUsage> | null
) =>
  !!usage?.complete &&
  !permix.check('ai.query.completeUnlimited') &&
  usage.complete.used >= usage.complete.max &&
  Date.now() < usage.complete.resetAt.getTime()
