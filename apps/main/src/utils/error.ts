import {
  SESSION_EXPIRED_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
} from '@tamery/shared/constants'
import { Unauthorized } from '@tamery/shared/errors/http'
import { UPDATE_REQUIRED_MESSAGE } from '@tamery/shared/rpc'
import { Predicate, Schema } from 'effect'
import { RpcClientError } from 'effect/rpc'
import { toast } from 'sonner'

import { authClient } from '~/core/auth'
import { posthog } from '~/core/posthog'

// WARN(contract): Better Auth's `throw: true` error carries only the HTTP status as its message; the server's own message is in `error.error`.
const getErrorMessage = (error: unknown) =>
  (Predicate.hasProperty(error, 'error') &&
  Predicate.hasProperty(error.error, 'message') &&
  typeof error.error.message === 'string'
    ? error.error.message
    : (error as Error)?.message) || UNKNOWN_ERROR_MESSAGE

/** WARN(contract): Better Auth also answers a wrong 2FA code with 401; only its `UNAUTHORIZED` code means the session is gone. */
const isSessionExpiredError = (error: unknown) =>
  (typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    error.status === 401 &&
    (!('code' in error) || error.code === 'UNAUTHORIZED')) ||
  error instanceof Unauthorized

export const handleError = async (error: unknown) => {
  if (!error) {
    return
  }

  const shouldIgnoreError =
    error instanceof Error
      ? error.name === 'AbortError' ||
        error.message.includes('net::') ||
        error.message.toLowerCase().includes('failed to fetch') ||
        error.message.toLowerCase().includes('cannot parse response body') ||
        (error instanceof RpcClientError.RpcClientError &&
          error.reason._tag === 'HttpError' &&
          error.reason.kind === 'TransportError')
      : false

  if (Schema.isSchemaError(error)) {
    handleUpdateRequired()
    return
  }

  if (shouldIgnoreError) {
    return
  }

  if (isSessionExpiredError(error)) {
    toast.info(SESSION_EXPIRED_MESSAGE, {
      id: 'session-expired',
    })
    void posthog.reset()
    await authClient.signOut()
    return
  }

  const message = getErrorMessage(error)

  toast.error(message, { id: `error-${message}` })
}

export const handleUpdateRequired = () => {
  toast.error(UPDATE_REQUIRED_MESSAGE, {
    action: { label: 'Reload', onClick: () => window.location.reload() },
    duration: Number.POSITIVE_INFINITY,
    id: 'update-required',
  })
}
