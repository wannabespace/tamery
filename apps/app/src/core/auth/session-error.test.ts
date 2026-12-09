import { expect, test } from 'bun:test'

import { isSessionExpiredError } from './session-error'

test('a 401 with no code or UNAUTHORIZED ends the session', () => {
  expect(isSessionExpiredError({ status: 401 })).toBe(true)
  expect(isSessionExpiredError({ code: 'UNAUTHORIZED', status: 401 })).toBe(
    true
  )
})

test('a wrong 2FA code keeps the session', () => {
  expect(isSessionExpiredError({ code: 'INVALID_CODE', status: 401 })).toBe(
    false
  )
})
