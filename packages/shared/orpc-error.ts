import { COMMON_ERROR_STATUS_MAP, ORPCError } from '@orpc/client'

import { aiBudgetStatus } from './credits'

// WARN: oRPC's wire format carries no status; a Tamery code that is not a server error must be listed here, or the app takes it for one. The API's `ERROR_STATUS_MAP` answers with the same statuses.
export const ERROR_STATUS = {
  ...COMMON_ERROR_STATUS_MAP,
  ...aiBudgetStatus,
}

export const hasErrorCode = <TCode extends keyof typeof ERROR_STATUS>(
  error: unknown,
  code: TCode
): error is ORPCError<TCode, unknown> =>
  error instanceof ORPCError && error.code === code
