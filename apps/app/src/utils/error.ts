import {
  PROXY_ERROR_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
} from '@tamery/shared/constants'
import { UPDATE_REQUIRED_MESSAGE } from '@tamery/shared/rpc'
import { Predicate } from 'effect'
import { toast } from 'sonner'

import { fullSignOut } from '~/lib/auth'
import { isAuthLocation } from '~/lib/last-location'

// WARN(contract): Better Auth's `throw: true` error carries only the HTTP status as its message; the server's own message is in `error.error`.
const getErrorMessage = (error: unknown) =>
  (Predicate.hasProperty(error, 'error') &&
  Predicate.hasProperty(error.error, 'message') &&
  typeof error.error.message === 'string'
    ? error.error.message
    : (error as Error)?.message) || UNKNOWN_ERROR_MESSAGE

/** WARN(contract): Better Auth also answers a wrong 2FA code with 401; only its `UNAUTHORIZED` code means the session is gone. */
export const isSessionExpiredError = (error: unknown) =>
  (Predicate.hasProperty(error, 'status') &&
    error.status === 401 &&
    (!Predicate.hasProperty(error, 'code') || error.code === 'UNAUTHORIZED')) ||
  Predicate.isTagged(error, 'Unauthorized')

const isTransportFailure = (error: unknown) =>
  Predicate.isTagged(error, 'RpcClientError') &&
  Predicate.hasProperty(error, 'reason') &&
  !Predicate.isTagged(error.reason, 'RpcClientDefect')

/** WARN(contract): A failure the rpc declares is answered with its own message, whatever its status; only an undeclared one is the server's fault. */
export const isServerError = (error: unknown) =>
  Predicate.isTagged(error, 'RpcClientError') ||
  (!Predicate.hasProperty(error, '_tag') &&
    Predicate.hasProperty(error, 'status') &&
    typeof error.status === 'number' &&
    error.status >= 500)

export const handleError = async (error: unknown, silent = false) => {
  if (!error) {
    return
  }

  const shouldIgnoreError =
    isTransportFailure(error) ||
    (error instanceof Error
      ? error.name === 'AbortError' ||
        error.message.includes('net::') ||
        error.message.toLowerCase().includes('failed to fetch') ||
        error.message.toLowerCase().includes('cannot parse response body') ||
        error.message.includes(PROXY_ERROR_MESSAGE)
      : false)

  if (shouldIgnoreError || (!navigator.onLine && isServerError(error))) {
    return
  }

  if (isSessionExpiredError(error)) {
    if (isAuthLocation()) {
      return
    }

    toast.info(SESSION_EXPIRED_MESSAGE, {
      id: 'session-expired',
    })
    await fullSignOut()
    return
  }

  if (silent) {
    return
  }

  const message = getErrorMessage(error)

  toast.error(
    isServerError(error)
      ? 'Something went wrong with our server. You can continue working, but some features may not work as expected.'
      : message,
    { id: `error-${message}` }
  )
}

export const handleUpdateRequired = () => {
  toast.error(UPDATE_REQUIRED_MESSAGE, {
    duration: Number.POSITIVE_INFINITY,
    id: 'update-required',
    ...(!window.electron && {
      action: { label: 'Reload', onClick: () => window.location.reload() },
    }),
  })
}
