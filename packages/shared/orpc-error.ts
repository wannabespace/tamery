import { COMMON_ERROR_STATUS_MAP, ORPCError } from '@orpc/client'

import { aiBudgetErrors } from './credits'

/** oRPC's wire format carries no status, so a client reads it from the code: a code of Tamery's own that is not a server error is listed here, or the app takes it for one. */
export const ERROR_STATUS = {
  ...COMMON_ERROR_STATUS_MAP,
  AI_BUDGET_SPENT: aiBudgetErrors.AI_BUDGET_SPENT.status,
}

/** `code` is typed against oRPC's common codes and Tamery's own, so a misspelled one fails to compile instead of never matching. */
export const hasErrorCode = <TCode extends keyof typeof ERROR_STATUS>(
  error: unknown,
  code: TCode
): error is ORPCError<TCode, unknown> =>
  error instanceof ORPCError && error.code === code
