import { expect, mock, test } from 'bun:test'

mock.module('seitu/web', () => ({
  createWebStorageValue: <T>({ defaultValue }: { defaultValue: T }) => {
    let value = defaultValue
    return {
      get: () => value,
      set: (update: (current: T) => T) => {
        value = update(value)
      },
    }
  },
}))

const { chatDraftWrites, chatDraftsValue, getPinnedProvider } =
  await import('./stores')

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

test('a cleared draft stays empty when the composer unmounts with a write still pending', () => {
  chatDraftWrites.schedule('chat', 'resource', 'select')
  chatDraftWrites.flush('chat')
  expect(chatDraftsValue.get().chat?.text).toBe('select')
  chatDraftWrites.schedule('chat', 'resource', 'select 1')
  chatDraftWrites.clear('chat', 'resource')
  chatDraftWrites.flush('chat')
  expect(chatDraftsValue.get().chat).toBeUndefined()
})
