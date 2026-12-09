import { beforeEach, expect, mock, test } from 'bun:test'

import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'

let values: Record<string, unknown> = {}
const fetched: string[] = []

mock.module('electron', () => ({ app: { getVersion: () => '1.0.0' } }))
mock.module('../keys/private-store', () => ({
  createPrivateStore: ({
    defaults,
  }: {
    defaults: Record<string, unknown>
  }) => ({
    get: (key: string) => (key in values ? values[key] : defaults[key]),
    set: (key: string, value: unknown) => {
      values[key] = value
    },
  }),
}))

const { mcpServers } = await import('./mcp-servers')

const failure = (effect: Effect.Effect<unknown, { message: string }>) =>
  Effect.runPromise(Effect.flip(effect)).then(({ message }) => message)

beforeEach(() => {
  values = {}
  fetched.length = 0
  globalThis.fetch = Object.assign(
    (input: string | URL | Request) => {
      fetched.push(String(input))
      return Promise.resolve(new Response(null, { status: 500 }))
    },
    { preconnect: () => {} }
  )
})

test.each([
  'http://169.254.169.254/latest/meta-data',
  'http://192.168.1.1/mcp',
  'https://example.com/mcp',
])('a window cannot point main at %s', async (url) => {
  expect(await failure(mcpServers.add({ name: 'Metadata', url }))).toBe(
    'Tamery refused this MCP server request.'
  )
  expect(mcpServers.list()).toEqual([])
})

test('a window names a server by id and main calls only one it holds and that is on', async () => {
  const id = await Effect.runPromise(
    mcpServers.add({ name: 'Paper Desktop', url: 'http://127.0.0.1:29979/mcp' })
  )
  await Effect.runPromise(mcpServers.setEnabled({ enabled: false, id }))

  const failures = await Promise.all(
    [id, SecureRandom.uuidV7Unsafe()].map((serverId) =>
      failure(mcpServers.call({ args: {}, serverId, tool: 'get_selection' }))
    )
  )

  expect(failures).toEqual(
    Array.from(
      { length: 2 },
      () => 'This MCP server is off or no longer on this computer.'
    )
  )
  expect(fetched).toEqual([])
})

test('a call with an address in it is refused before main dials anything', async () => {
  expect(
    await failure(
      mcpServers.call({
        args: {},
        serverId: 'http://169.254.169.254',
        tool: 'get',
      })
    )
  ).toBe('Tamery refused this MCP server request.')
  expect(fetched).toEqual([])
})
