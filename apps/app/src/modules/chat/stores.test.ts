import { expect, test } from 'bun:test'

import { getPinnedProvider } from './stores'

const providers = [
  { enabled: true, id: 'on' },
  { enabled: false, id: 'off' },
]

test('a chat keeps its pin while the provider is off, and has none once it is gone', () => {
  const pins = { gone: 'deleted', off: 'off', on: 'on' }
  expect(getPinnedProvider(providers, 'on', pins)).toBe(providers[0])
  expect(getPinnedProvider(providers, 'off', pins)).toBe(providers[1])
  expect(getPinnedProvider(providers, 'gone', pins)).toBeUndefined()
  expect(getPinnedProvider(providers, 'unpinned', pins)).toBeUndefined()
})
