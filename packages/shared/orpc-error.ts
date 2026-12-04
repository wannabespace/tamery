import { ORPCError } from '@orpc/client'
import type { COMMON_ERROR_STATUS_MAP } from '@orpc/client'

type LegacyCode =
  | 'AI_BUDGET_SPENT'
  | 'LOCKED'
  | 'MODEL_UNAVAILABLE'
  | 'NO_AI_PROVIDER'
  | 'NOT_SYNCED'
  | 'READ_ONLY'
  | 'TOO_MANY_ATTEMPTS'
  | 'WRONG_PASSWORD'

export const hasErrorCode = <
  TCode extends keyof typeof COMMON_ERROR_STATUS_MAP | LegacyCode,
>(
  error: unknown,
  code: TCode
): error is ORPCError<TCode, unknown> =>
  error instanceof ORPCError && error.code === code
