import {
  SESSION_EXPIRED_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
} from '@tamery/shared/constants'
import { Unauthorized } from '@tamery/shared/errors/http'
import { UPDATE_REQUIRED_MESSAGE } from '@tamery/shared/rpc'
import { RpcClientError } from 'effect/rpc'
import { toast } from 'sonner'

import { authClient } from '~/lib/auth'
import { posthog } from '~/lib/posthog'

const getErrorMessage = (error: unknown) =>
  (error as Error)?.message || UNKNOWN_ERROR_MESSAGE

const isSessionExpiredError = (error: unknown) =>
  (typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    error.status === 401) ||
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
