import { expect, mock, test } from 'bun:test'

import { ManagedRuntime } from 'effect'

let values: Record<string, unknown> = {}

mock.module('./private-store', () => ({
  createPrivateStore: ({
    defaults,
  }: {
    defaults: Record<string, unknown>
  }) => ({
    get: (key: string) => (key in values ? values[key] : defaults[key]),
    set: (key: string, value: unknown) => {
      values = { ...values, [key]: value }
    },
  }),
}))

const { Mcp } = await import('./mcp')

const runtime = ManagedRuntime.make(Mcp.layer)
const mcp = await runtime.runPromise(Mcp)

test('two turn-ons at once start one server and keep the token', async () => {
  values = { token: 'agent-token' }
  const statuses = await Promise.all([
    runtime.runPromise(mcp.setEnabled(true)),
    runtime.runPromise(mcp.setEnabled(true)),
  ])
  expect(statuses.map(({ state }) => state)).toEqual(['running', 'running'])
  expect(values.token).toBe('agent-token')
  await runtime.dispose()
})
