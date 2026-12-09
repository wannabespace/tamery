import { connectionParts } from '@tamery/connection/connection-parts'
import {
  adviseRetry,
  diagnoseConnectionError,
  isConnectionFailure,
  isProxyFailure,
  OFFLINE_DIAGNOSIS,
} from '@tamery/connection/diagnose'
import { isDriverError } from '@tamery/connection/errors/errors'
import { isLocalHost } from '@tamery/connection/hosts'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { Effect, Redacted } from 'effect'

import { posthog } from '~/core/analytics/posthog'
import { ProxyUnreachable } from '~/core/api/errors'
import { failedAttempt } from '~/core/api/failed-attempt'
import { getCollections } from '~/core/collections'
import { runtime } from '~/core/runtime/runtime'
import { useIsOnline } from '~/store'

const NETWORK_ERROR_CODES = [
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  'ESOCKETTIMEDOUT',
  'ENETUNREACH',
  'EHOSTUNREACH',
]

const reported = new WeakSet<Error>()

export const reportConnectionFailure = (
  error: unknown,
  connectionString: string
) => {
  if (
    !(error instanceof Error) ||
    reported.has(error) ||
    !isConnectionFailure(error.message)
  ) {
    return
  }
  reported.add(error)
  const { host, type } = connectionParts.parse(connectionString)
  posthog.capture('connection_failed', {
    db_type: type,
    error_code: isProxyFailure(error.message)
      ? 'proxy'
      : (NETWORK_ERROR_CODES.find((code) => error.message.includes(code)) ??
        'other'),
    is_local: isLocalHost(host),
  })
}

/** WARN(security): Cache only what the UI shows: a fix patch carries decrypted driver options, and the key never holds the error message. */
export const diagnosisQueryOptions = (connectionId: string, error: Error) => {
  const attempt = failedAttempt(error)
  return queryOptions({
    placeholderData: undefined,
    queryFn: async ({ signal }) => {
      const parts = await runtime.runPromise(
        getCollections()
          .connectionStringsCollection.utils.decrypt(connectionId)
          .pipe(
            Effect.map((connectionString) =>
              connectionParts.parse(Redacted.value(connectionString))
            )
          ),
        { signal }
      )
      const diagnosis = diagnoseConnectionError({
        desktop: !!window.electron,
        error: isDriverError(error) ? error : undefined,
        message: error.message,
        online: attempt.online,
        parts,
      })
      return (
        diagnosis && {
          hint: diagnosis.hint,
          ...(diagnosis.offline && { offline: true as const }),
          title: diagnosis.title,
        }
      )
    },
    queryKey: ['connection', connectionId, 'diagnosis', attempt.id],
    throwOnError: false,
  })
}

export const useDiagnosis = (connectionId: string, error: Error) => {
  const online = useIsOnline()
  const { data, isPending } = useQuery(
    diagnosisQueryOptions(connectionId, error)
  )
  return isPending ? undefined : adviseRetry(data ?? null, online)
}

export const diagnoseProxyFailure = (error: Error, online: boolean) =>
  error instanceof ProxyUnreachable && !failedAttempt(error).online
    ? adviseRetry(OFFLINE_DIAGNOSIS, online)
    : null
