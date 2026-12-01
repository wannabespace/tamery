import { expect, test } from 'bun:test'

import { AUTH_COOKIE_PREFIX } from './constants'
import { hasSessionCookie } from './session-cookie'

const token = `${AUTH_COOKIE_PREFIX}.session_token`
const legacy = `${AUTH_COOKIE_PREFIX}-session_token`

test('a session cookie is the prefixed token name, secure or not', () => {
  expect(hasSessionCookie(null)).toBe(false)
  expect(hasSessionCookie('')).toBe(false)
  expect(hasSessionCookie(`${token}=abc`)).toBe(true)
  expect(hasSessionCookie(`__Secure-${token}=abc`)).toBe(true)
  expect(hasSessionCookie(`${legacy}=abc`)).toBe(true)
  expect(hasSessionCookie(`__Secure-${legacy}=abc`)).toBe(true)
  expect(hasSessionCookie(`theme=dark; ${token}=abc; other=1`)).toBe(true)
  expect(hasSessionCookie(`  __Secure-${token}=`)).toBe(true)
})

test('a lookalike name or a value is not a session cookie', () => {
  expect(hasSessionCookie(`x${token}=abc`)).toBe(false)
  expect(hasSessionCookie(`${token}.0=abc`)).toBe(false)
  expect(hasSessionCookie(`evil=${token}`)).toBe(false)
  expect(hasSessionCookie(`__Host-${token}=abc`)).toBe(false)
  expect(hasSessionCookie('better-auth.session_token=abc')).toBe(false)
})
