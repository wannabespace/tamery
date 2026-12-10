import { expect, test } from 'bun:test'

import { Redacted } from 'effect'

import { keychainFailed } from './errors'

test('only a locked keychain asks to unlock the iPhone, and every failure keeps its cause', () => {
  const locked = new Error(
    "Calling the 'getValueWithKeyAsync' function has failed\n→ Caused by: User interaction is not allowed."
  )
  const failed = new Error(
    'Calling the function has failed\n→ Caused by: I/O error.'
  )
  expect(keychainFailed(locked).message).toContain('Unlock your iPhone')
  expect(keychainFailed(failed).message).not.toContain('Unlock')
  expect(Redacted.value(keychainFailed(failed).cause)).toBe(failed)
})
