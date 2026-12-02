import {
  PROXY_ERROR_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
} from '@tamery/shared/constants'
import { errorStatus } from '@tamery/shared/errors/http'
import { Predicate } from 'effect'
import { toast } from 'sonner'

import { fullSignOut } from '~/lib/auth'
import { isAuthLocation } from '~/lib/last-location'

const getErrorMessage = (error: unknown) =>
  (error as Error)?.message || UNKNOWN_ERROR_MESSAGE

export const isSessionExpiredError = (error: unknown) =>
  (Predicate.hasProperty(error, 'status') && error.status === 401) ||
  Predicate.isTagged(error, 'Unauthorized')

export const isServerError = (error: unknown) =>
  Predicate.hasProperty(error, '_tag')
    ? errorStatus(error) >= 500
    : Predicate.hasProperty(error, 'status') &&
      typeof error.status === 'number' &&
      error.status >= 500

export const handleError = async (error: unknown) => {
  if (!error) {
    return
  }

  const shouldIgnoreError =
    Predicate.isTagged(error, 'RpcClientError') ||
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

  const message = getErrorMessage(error)

  toast.error(
    isServerError(error)
      ? 'Something went wrong with our server. You can continue working, but some features may not work as expected.'
      : message,
    { id: `error-${message}` }
  )
}
