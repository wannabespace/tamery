import {
  isConnectionFailure,
  isProxyFailure,
} from '@tamery/connection/diagnose'

const EXPECTED_ERRORS = [
  'resizeobserver loop',
  'failed to fetch',
  'network error',
  'networkerror',
]

const isExpectedError = (message: string) => {
  const lower = message.toLowerCase()
  return EXPECTED_ERRORS.some((error) => lower.includes(error))
}

// oxlint-disable-next-line tamery/no-comments
// `messages` must hold every entry of one `$exception_list`: PostHog lists each cause on its own.
export const isExpectedException = (messages: string[], online: boolean) =>
  !(online && messages.some(isProxyFailure)) &&
  messages.some(
    (message) => isExpectedError(message) || isConnectionFailure(message)
  )
