import { expect, mock, test } from 'bun:test'

import { onlineManager } from '@tanstack/react-query'

mock.module('expo-sqlite/kv-store', () => ({
  default: { getItemSync: () => null, setItemSync: () => null },
}))

const { beforeSend } = await import('./posthog')

const exception = (value: string) => ({
  event: '$exception',
  properties: { $exception_list: [{ type: 'Error', value }] },
})

test('an exception loses the password in a connection string', () => {
  onlineManager.setOnline(true)
  expect(
    JSON.stringify(
      beforeSend(
        exception('connect to postgres://u:hunter2@db.example.com/app')
      )
    )
  ).not.toContain('hunter2')
})

test('an exception raised offline is dropped', () => {
  onlineManager.setOnline(false)
  expect(beforeSend(exception('Network request failed'))).toBeNull()
})

test('other events pass untouched', () => {
  onlineManager.setOnline(false)
  const event = { event: 'query_run', properties: { rows: 1 } }
  expect(beforeSend(event)).toBe(event)
})
