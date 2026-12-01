import { AUTH_COOKIE_PREFIX } from './constants'

// WARN: Better Auth still accepts the legacy hyphen cookie (`tamery-session_token`). Treating it as absent renders that visitor signed out.
const sessionCookieNames = new Set(
  [
    `${AUTH_COOKIE_PREFIX}.session_token`,
    `${AUTH_COOKIE_PREFIX}-session_token`,
  ].flatMap((name) => [name, `__Secure-${name}`])
)

export const hasSessionCookie = (header: string | null) => {
  if (!header) {
    return false
  }

  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    const name = (separator === -1 ? part : part.slice(0, separator)).trim()

    if (sessionCookieNames.has(name)) {
      return true
    }
  }

  return false
}
