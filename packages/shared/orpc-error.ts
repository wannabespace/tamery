import { COMMON_ERROR_STATUS_MAP, ORPCError } from '@orpc/client'

import { aiBudgetErrors } from './credits'

// WARN: oRPC's wire format carries no status; a Tamery code that is not a server error must be listed here, or the app takes it for one.
export const ERROR_STATUS = {
  ...COMMON_ERROR_STATUS_MAP,
  AI_BUDGET_SPENT: aiBudgetErrors.AI_BUDGET_SPENT.status,
}

export const hasErrorCode = <TCode extends keyof typeof ERROR_STATUS>(
  error: unknown,
  code: TCode
): error is ORPCError<TCode, unknown> =>
  error instanceof ORPCError && error.code === code
