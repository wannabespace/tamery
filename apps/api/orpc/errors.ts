import { COMMON_ERROR_STATUS_MAP, ORPCError } from '@orpc/server'
import { PrivateAiEndpoint } from '@tamery/shared/errors/ai'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import {
  DictationNotSupported,
  ModelUnavailable,
  PinnedProviderUnavailable,
  WebSearchNotSupported,
} from '@tamery/shared/errors/chat'
import { errorStatus, schemaStatus } from '@tamery/shared/errors/http'
import {
  ShareHostPrivate,
  ShareLocked,
  ShareNotSynced,
  ShareReadOnly,
  ShareUnavailable,
  ShareUnreachable,
  TooManyPasswordAttempts,
  WrongSharePassword,
} from '@tamery/shared/errors/shares'

// WARN(contract): Old clients read these codes; an Effect RPC error missing here answers the common code of its status.
export const LEGACY_CODES = [
  [AiBudgetSpent, 'AI_BUDGET_SPENT'],
  [DictationNotSupported, 'NOT_SUPPORTED'],
  [ModelUnavailable, 'MODEL_UNAVAILABLE'],
  [NoAiProvider, 'NO_AI_PROVIDER'],
  [PinnedProviderUnavailable, 'MODEL_UNAVAILABLE'],
  [PrivateAiEndpoint, 'PRIVATE_ENDPOINT'],
  [ShareHostPrivate, 'PRIVATE_HOST'],
  [ShareLocked, 'LOCKED'],
  [ShareNotSynced, 'NOT_SYNCED'],
  [ShareReadOnly, 'READ_ONLY'],
  [ShareUnavailable, 'UNAVAILABLE'],
  [ShareUnreachable, 'UNREACHABLE'],
  [TooManyPasswordAttempts, 'TOO_MANY_ATTEMPTS'],
  [WebSearchNotSupported, 'NOT_SUPPORTED'],
  [WrongSharePassword, 'WRONG_PASSWORD'],
] as const

// WARN(engine): oRPC's wire format carries no status, so an undeclared code answers 400.
export const ERROR_STATUS: Record<string, number> = {
  ...COMMON_ERROR_STATUS_MAP,
  ...Object.fromEntries(
    LEGACY_CODES.map(([error, code]) => [code, schemaStatus(error)])
  ),
}

const STATUS_CODES: Record<number, string> = Object.fromEntries(
  Object.entries(COMMON_ERROR_STATUS_MAP).map(([code, status]) => [
    status,
    code,
  ])
)

export const toORPCError = (error: unknown) => {
  if (!(error instanceof Error && '_tag' in error)) {
    return null
  }
  const code =
    LEGACY_CODES.find(([legacy]) => error instanceof legacy)?.[1] ??
    STATUS_CODES[errorStatus(error)] ??
    'INTERNAL_SERVER_ERROR'
  const { _tag, message, ...data } = error as Error & Record<string, unknown>
  return new ORPCError(code, {
    cause: error,
    data: Object.keys(data).length > 0 ? data : undefined,
    message,
  })
}
