import { expect, test } from 'bun:test'

import { usageResetsAt } from './usage'

test('usage resets at the next Monday 00:00 UTC, and Monday itself starts a new week', () => {
  const nextMonday = Date.UTC(2026, 11, 7)
  expect(usageResetsAt(new Date(Date.UTC(2026, 11, 1, 12)))).toBe(nextMonday)
  expect(usageResetsAt(new Date(nextMonday - 1))).toBe(nextMonday)
  expect(usageResetsAt(new Date(nextMonday))).toBe(Date.UTC(2026, 11, 14))
})
