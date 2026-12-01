import { describe, expect, test } from 'bun:test'

import { permissionOutcome } from './acp-permission'

const always = {
  kind: 'allow_always' as const,
  name: 'Always allow',
  optionId: 'always',
}
const never = {
  kind: 'reject_always' as const,
  name: 'Never',
  optionId: 'never',
}
const options = [
  always,
  { kind: 'allow_once' as const, name: 'Allow', optionId: 'allow' },
  { kind: 'reject_once' as const, name: 'Reject', optionId: 'reject' },
  never,
]

describe('permissionOutcome', () => {
  test('Allow picks the one-time allow option', () => {
    expect(permissionOutcome(options, true)).toEqual({
      optionId: 'allow',
      outcome: 'selected',
    })
  })

  test('Decline picks the one-time reject option', () => {
    expect(permissionOutcome(options, false)).toEqual({
      optionId: 'reject',
      outcome: 'selected',
    })
  })

  test('never grants a standing rule when no one-time option exists', () => {
    expect(permissionOutcome([always, never], true)).toEqual({
      outcome: 'cancelled',
    })
    expect(permissionOutcome([always, never], false)).toEqual({
      outcome: 'cancelled',
    })
  })
})
