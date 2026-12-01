import { expect, test } from 'bun:test'

import { Hono } from 'hono'

import { logRequests } from './request-log'
import type { AppVariables } from './variables'

const failing = (path: string, log: (info: Record<string, unknown>) => void) =>
  new Hono<{ Variables: AppVariables }>()
    .use(
      '*',
      logRequests((_, info) => log(info))
    )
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
  let line: Record<string, unknown> = {}
  await failing(path, (info) => {
    line = info
  }).request(path, { method: 'POST' })
  return line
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
