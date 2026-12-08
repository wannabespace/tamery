import { expect, mock, test } from 'bun:test'
import { once } from 'node:events'
import { createServer } from 'node:net'

import * as ports from '@tamery/shared/net/ports'
import { Effect, Layer, ManagedRuntime } from 'effect'

let values: Record<string, unknown> = {}

mock.module('../keys/private-store', () => ({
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

mock.module('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
}))

const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const { port } = probe.address() as { port: number }
probe.close()

mock.module('@tamery/shared/net/ports', () => ({
  ...ports,
  PORTS: { ...ports.PORTS, MCP: port },
}))

const { AgentActivity } = await import('../agents/agent-activity')
const { Mcp } = await import('./mcp')

const runtime = ManagedRuntime.make(
  Mcp.layer.pipe(
    Layer.provide(
      Layer.succeed(AgentActivity, {
        clear: Effect.void,
        list: Effect.succeed([]),
        record: () => Effect.void,
        recordMcp: () => Effect.void,
      })
    )
  )
)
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
