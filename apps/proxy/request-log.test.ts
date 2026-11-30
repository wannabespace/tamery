import { expect, mock, spyOn, test } from 'bun:test'

import { Hono } from 'hono'

import type { AppVariables } from './variables'

mock.module('~/env', () => ({ env: {}, nodeEnv: 'production' }))
const { logRequests } = await import('./request-log')

const failing = (path: string) =>
  new Hono<{ Variables: AppVariables }>()
    .use('*', logRequests)
    .post(path, (c) => {
      c.set('logEvent', {
        ...c.get('logEvent'),
        code: 'INTERNAL_SERVER_ERROR',
        error: { message: 'Key (card)=(4111) already exists' },
        userId: 'owner',
      })
      return c.json({ message: 'Key (card)=(4111) already exists' }, 500)
    })

const logged = async (path: string) => {
  const error = spyOn(console, 'error').mockImplementation(() => {})
  await failing(path).request(path, { method: 'POST' })
  const [line] = error.mock.calls.at(-1) ?? []
  error.mockRestore()
  return JSON.parse(String(line)) as Record<string, unknown>
}

test('a failed query logs its status and code, never the driver message', async () => {
  const log = await logged('/rpc/query/postgres/execute')
  expect(JSON.stringify(log)).not.toContain('4111')
  expect(log).toMatchObject({
    code: 'INTERNAL_SERVER_ERROR',
    status: 500,
    userId: 'owner',
  })
})

test('any other failure keeps its error and body', async () => {
  const log = await logged('/rpc/shares/rows')
  expect(log.body).toContain('4111')
  expect(log.error).toEqual({ message: 'Key (card)=(4111) already exists' })
})
