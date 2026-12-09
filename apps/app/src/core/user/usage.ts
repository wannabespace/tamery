import type { GetUsage } from '@tamery/api-contract/billing/get-usage'
import type { Rpc } from 'effect/rpc'

import { rpc } from '~/core/api/rpc'

import { permix } from './permissions'

export const usageQueryOptions = rpc.GetUsage.queryOptions()

export const isCompletionLimitReached = (
  usage: Rpc.Success<typeof GetUsage> | null
) =>
  !!usage?.complete &&
  !permix.check('ai.query.completeUnlimited') &&
  usage.complete.used >= usage.complete.max &&
  Date.now() < usage.complete.resetAt.getTime()
