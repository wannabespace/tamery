import { expect, mock, test } from 'bun:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { Context, Effect, Layer, ManagedRuntime } from 'effect'

const agent = { args: [], command: 'mock', id: 'mock', name: 'Mock' }
let disposed = 0
const reads: PromiseWithResolvers<unknown>[] = []
const unread: unknown[] = []
const enqueue = (message: unknown) => {
  const read = reads.shift()
  if (read) {
    read.resolve(message)
  } else {
    unread.push(message)
  }
}

mock.module('../keys/private-store', () => ({
  createPrivateStore: ({
    defaults,
  }: {
    defaults: Record<string, unknown>
  }) => ({
    get: (key: string) => defaults[key],
    set: () => null,
  }),
}))
mock.module('../mcp/mcp', () => ({
  Mcp: class Mcp extends Context.Service<Mcp, object>()('test/Mcp') {},
}))
mock.module('./acp-agents', () => ({
  agentFolder: { get: Effect.succeed('/agent') },
  confirmNewAgent: () => Effect.die('unused'),
  findAgent: () => Effect.succeed(agent),
  listAgents: () => [agent],
  presetAgent: () => Effect.die('unused'),
  rememberPresets: () => null,
  removeAgent: () => null,
  saveAgent: () => null,
}))
mock.module('./acp-session', () => ({
  openAcpSession: () => () =>
    Effect.acquireRelease(
      Effect.succeed({
        cancel: () => {
          enqueue({ kind: 'stop', response: { stopReason: 'cancelled' } })
          return Promise.resolve()
        },
        report: { finish: () => ({}), read: () => null },
        session: {
          nextUpdate: () => {
            if (unread.length > 0) {
              return Promise.resolve(unread.shift())
            }
            const read = Promise.withResolvers<unknown>()
            reads.push(read)
            return read.promise
          },
          prompt: () => Promise.withResolvers().promise,
        },
        watch: () => Effect.void,
      }),
      () =>
        Effect.sync(() => {
          disposed += 1
        })
    ),
}))

const { Acp } = await import('./acp')
const { Mcp } = await import('../mcp/mcp')

const until = async (done: () => boolean): Promise<void> => {
  if (done()) {
    return
  }
  await sleep(1)
  await until(done)
}

const runtime = ManagedRuntime.make(
  Acp.layer.pipe(Layer.provide(Layer.succeed(Mcp, {} as never)))
)
const acp = await runtime.runPromise(Acp)

test('a stopped turn takes the agent’s stop at once and keeps its session', async () => {
  const chatId = '0190a1b2-0000-7000-8000-0000000000a1'
  const turn = runtime.runPromise(
    acp.prompt({
      agentId: 'mock',
      chatId,
      fresh: false,
      history: null,
      text: 'Hi',
    })
  )
  await until(() => reads.length > 0)

  const stopped = runtime.runPromise(acp.cancel(chatId)).then(() => 'stopped')

  expect(await Promise.race([stopped, sleep(1000, 'still stopping')])).toBe(
    'stopped'
  )
  expect(await turn).toEqual({ kind: 'answered', report: {} })
  expect(disposed).toBe(0)
})
