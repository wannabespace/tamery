import { expect, mock, test } from 'bun:test'
import { EventEmitter } from 'node:events'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect, ManagedRuntime } from 'effect'

import type { QueryProcessReply, QueryProcessRequest } from '../query'

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's UtilityProcess is a Node EventEmitter.
class FakeWorker extends EventEmitter {
  requests: QueryProcessRequest[] = []
  killed = false

  postMessage(request: QueryProcessRequest) {
    this.requests.push(request)
  }

  reply(message: QueryProcessReply) {
    this.emit('message', message)
  }

  kill() {
    this.killed = true
    queueMicrotask(() => this.emit('exit'))
  }
}

const workers: FakeWorker[] = []

mock.module('electron', () => ({
  BrowserWindow: { getFocusedWindow: () => null },
  dialog: {},
  utilityProcess: {
    fork: () => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker
    },
  },
}))

const { QueryProcess } = await import('./query-process')

const runtime = ManagedRuntime.make(QueryProcess.layer)

const call = Effect.andThen(QueryProcess, (queryProcess) =>
  queryProcess.call(Dialect.Postgres, 'execute', {
    connectionString: 'postgres://x',
    query: 'select 1',
  })
)

const run = (): Promise<unknown> => runtime.runPromise(call)

const settled = async (index: number, count: number) => {
  while ((workers[index]?.requests.length ?? 0) < count) {
    // oxlint-disable-next-line no-await-in-loop -- polling the fake
    await Bun.sleep(1)
  }
  return workers[index] as FakeWorker
}

test('a call forks the process once and settles with its reply', async () => {
  const first = run()
  const second = run()
  const worker = await settled(0, 2)
  expect(workers).toHaveLength(1)
  for (const request of worker.requests) {
    if (request.type === 'call') {
      worker.reply({
        id: request.id,
        result: { success: request.id },
        type: 'result',
      })
    }
  }
  expect([await first, await second]).toEqual([{ success: 0 }, { success: 1 }])
})

test('an error reply rejects with its text', async () => {
  const failed = run()
  const worker = await settled(0, 3)
  worker.reply({ error: 'boom', id: 2, type: 'error' })
  await expect(failed).rejects.toMatchObject({ message: 'boom' })
})

test('an exit fails what was in flight, and the next call forks a new process', async () => {
  const pending = run()
  const worker = await settled(0, 4)
  worker.emit('exit')
  await expect(pending).rejects.toMatchObject({
    message: 'The database process stopped',
  })
  const next = run()
  const restarted = await settled(1, 1)
  expect(workers).toHaveLength(2)
  restarted.reply({ id: 4, result: { success: 1 }, type: 'result' })
  expect(await next).toEqual({ success: 1 })
})

test('a copy log that throws still lets later replies through', async () => {
  const copy = runtime.runPromise(
    Effect.andThen(QueryProcess, (queryProcess) =>
      queryProcess.copyDatabase({ id: 'copy' } as never, () => {
        throw new Error('Object has been destroyed')
      })
    )
  )
  const worker = await settled(1, 2)
  worker.reply({ id: 5, line: 'copying', type: 'copyLog' })
  const next = run()
  await settled(1, 3)
  worker.reply({ id: 6, result: { success: 1 }, type: 'result' })
  expect(await next).toEqual({ success: 1 })
  worker.reply({ id: 5, result: null, type: 'result' })
  expect(await copy).toBeNull()
})

test('disposing the runtime kills the process', async () => {
  await runtime.dispose()
  expect(workers.at(-1)?.killed).toBe(true)
})
