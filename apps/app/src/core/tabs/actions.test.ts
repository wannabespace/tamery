import { expect, mock, test } from 'bun:test'

let state = { tabs: [{ id: 'chat:a' }, { id: 'table' }, { id: 'chat' }] }
mock.module('~/core/connection/stores', () => ({
  getConnectionResourceStore: () => ({
    set: (update: (current: typeof state) => typeof state) => {
      state = update(state)
    },
  }),
}))
mock.module('./kinds', () => ({ resolveTab: () => null }))

const { replaceTabId } = await import('./actions')

test('renaming a tab to an id that is already open closes it instead of opening the id twice', () => {
  replaceTabId('resource', 'chat', 'chat:a')
  expect(state.tabs).toStrictEqual([{ id: 'chat:a' }, { id: 'table' }])
})
