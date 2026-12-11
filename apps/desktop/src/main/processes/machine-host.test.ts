import { beforeEach, expect, mock, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as nextTick } from 'node:timers/promises'

import { configFiles } from '@tamery/cli/src/config-files'
import type { VaultAccount } from '@tamery/cli/src/vault'
import type { RemoteAgentPrompt } from '@tamery/shared/ai/remote-agent'
import { AgentsOff } from '@tamery/shared/errors/machine'
import { Effect, Layer, ManagedRuntime, Stream } from 'effect'

import type { MachineProcessReply, MachineProcessRequest } from '../machine'

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's UtilityProcess is a Node EventEmitter.
class FakeWorker extends EventEmitter {
  requests: MachineProcessRequest[] = []

  postMessage(request: MachineProcessRequest) {
    this.requests.push(request)
  }

  reply(message: MachineProcessReply) {
    this.emit('message', message)
  }

  kill() {
    queueMicrotask(() => this.emit('exit'))
  }
}

const until = async (done: () => boolean): Promise<void> => {
  if (done()) {
    return
  }
  await nextTick()
  await until(done)
}

let values: Record<string, unknown> = {}
let unwritable: string | null = null
let workers: FakeWorker[] = []
let forked = Promise.withResolvers<FakeWorker>()
const sent: { channel: string; window: number; status: unknown }[] = []
const boxes: {
  answer: (response: number, checkboxChecked?: boolean) => void
  checkboxLabel: string | undefined
  parent: unknown
  signal: AbortSignal
}[] = []
const userData = mkdtempSync(path.join(os.tmpdir(), 'machine-host-'))

mock.module('../keys/private-store', () => ({
  createPrivateStore: ({
    defaults,
  }: {
    defaults: Record<string, unknown>
  }) => ({
    delete: (key: string) => {
      Reflect.deleteProperty(values, key)
    },
    get: (key: string) => (key in values ? values[key] : defaults[key]),
    set: (key: string | Record<string, unknown>, value?: unknown) => {
      if (key === unwritable) {
        throw new Error('ENOSPC: no space left on device')
      }
      values =
        typeof key === 'string'
          ? { ...values, [key]: value }
          : { ...values, ...key }
    },
  }),
}))
let windows = [1, 2]
mock.module('electron', () => ({
  app: { focus: () => null, getPath: () => userData },
  BrowserWindow: {
    getAllWindows: () =>
      windows.map((window) => ({
        show: () => null,
        webContents: {
          send: (channel: string, status: unknown) =>
            sent.push({ channel, status, window }),
        },
        window,
      })),
    getFocusedWindow: () => null,
  },
  dialog: {
    showMessageBox: (
      parent: unknown,
      { checkboxLabel, signal }: { checkboxLabel?: string; signal: AbortSignal }
    ) => {
      const { promise, resolve } = Promise.withResolvers<{
        checkboxChecked: boolean
        response: number
      }>()
      const answer = (response: number, checkboxChecked = false) =>
        resolve({ checkboxChecked, response })
      signal.addEventListener('abort', () => answer(0))
      boxes.push({ answer, checkboxLabel, parent, signal })
      return promise
    },
  },
  safeStorage: {
    decryptStringAsync: (sealed: Buffer) =>
      Promise.resolve({ result: sealed.toString() }),
    encryptStringAsync: (key: string) => Promise.resolve(Buffer.from(key)),
  },
  utilityProcess: {
    fork: () => {
      const worker = new FakeWorker()
      workers.push(worker)
      forked.resolve(worker)
      return worker
    },
  },
}))

const { MachineHost } = await import('./machine-host')
const { AgentHost } = await import('../agents/agent-host')

const agentTurns: { from: string; prompt: RemoteAgentPrompt }[] = []
let agentStops = 0
const answered = {
  answer: { kind: 'answered' as const, report: {} },
  kind: 'answer' as const,
}

const devicesAsked: string[] = []
const agentHost = Layer.succeed(AgentHost, {
  allowDevice: (from) =>
    Effect.sync(() => {
      devicesAsked.push(from)
      return true
    }),
  list: Effect.succeed(['claude']),
  pickFolder: () => Effect.die('unused'),
  run: (prompt, from) => {
    if (prompt.agentId === 'off') {
      return Stream.fail(new AgentsOff())
    }
    agentTurns.push({ from, prompt })
    return prompt.agentId === 'hangs'
      ? Stream.never.pipe(
          Stream.ensuring(
            Effect.sync(() => {
              agentStops += 1
            })
          )
        )
      : Stream.make(answered)
  },
  setHosting: () => Effect.die('unused'),
  status: () => Effect.die('unused'),
})

const runtime = ManagedRuntime.make(
  MachineHost.layer.pipe(Layer.provide(agentHost))
)
const host = await runtime.runPromise(MachineHost)
const machineHost = {
  enable: (account: VaultAccount) => runtime.runPromise(host.enable(account)),
  forget: (token: string | null) => runtime.runPromise(host.forget(token)),
  renew: (account: VaultAccount) => runtime.runPromise(host.renew(account)),
  setPublicUrl: (change: Parameters<typeof host.setPublicUrl>[0]) =>
    runtime.runPromise(host.setPublicUrl(change)),
  status: host.status,
  turnOff: () => runtime.runPromise(host.turnOff),
  turnOn: (account: VaultAccount) => runtime.runPromise(host.turnOn(account)),
}

const account = { email: 'a@example.com', id: 'user-a', token: 'token-a' }
const nextAccount = { email: 'b@example.com', id: 'user-b', token: 'token-b' }
const url = 'http://127.0.0.1:26382'

const lastSentTo = (window: number) =>
  sent.findLast((message) => message.window === window)

const startWorker = async () => {
  const turnedOn = machineHost.turnOn(account)
  return { turnedOn, worker: await forked.promise }
}

beforeEach(async () => {
  await machineHost.turnOff()
  values = {}
  unwritable = null
  workers = []
  forked = Promise.withResolvers<FakeWorker>()
  sent.length = 0
  boxes.length = 0
})

test('turn on reports a failure after the worker forked', async () => {
  const { turnedOn, worker } = await startWorker()
  worker.reply({ message: 'Port 26382 is busy.', type: 'failed' })

  expect(await turnedOn).toMatchObject({
    message: 'Port 26382 is busy.',
    status: 'failed',
  })
})

test('turn on settles once the worker listens, and turn off works while it registers', async () => {
  const { turnedOn, worker } = await startWorker()
  worker.reply({ type: 'listening', url })

  expect(await turnedOn).toMatchObject({ status: 'on', turnedOff: false })
  expect(lastSentTo(2)).toMatchObject({
    channel: 'machine.status',
    status: { status: 'on' },
  })

  await machineHost.turnOff()
  worker.reply({ registerError: null, type: 'started', url })
  await nextTick()

  expect(machineHost.status()).toMatchObject({
    status: 'off',
    turnedOff: true,
  })
  expect(lastSentTo(1)).toMatchObject({
    status: { status: 'off', turnedOff: true },
  })
})

test('a machine key the store cannot save fails the start without a worker', async () => {
  unwritable = 'wrappedKey'

  expect(await machineHost.turnOn(account)).toMatchObject({ status: 'failed' })
  expect(workers).toHaveLength(0)
})

test('the account that signed out is refused as soon as sign-out begins', async () => {
  const forgotten = machineHost.forget(account.token)
  const late = Promise.allSettled([
    machineHost.enable(account),
    machineHost.turnOn(account),
  ])
  await forgotten
  const results = await late

  expect(
    results.map((result) =>
      result.status === 'rejected' ? String(result.reason) : result.status
    )
  ).toEqual([
    expect.stringContaining('signed out'),
    expect.stringContaining('signed out'),
  ])
  expect(workers).toHaveLength(0)
})

test('every window ends sign-out with no machine id, whatever the worker sends late', async () => {
  const idFile = path.join(
    userData,
    'machine',
    path.basename(configFiles.machineId)
  )
  const { turnedOn, worker } = await startWorker()
  mkdirSync(path.dirname(idFile), { recursive: true })
  writeFileSync(idFile, 'old-id')
  worker.reply({ type: 'listening', url })
  await turnedOn
  expect(lastSentTo(1)).toMatchObject({ status: { id: 'old-id' } })

  await machineHost.forget(account.token)
  worker.reply({ registerError: null, type: 'started', url })
  await nextTick()

  for (const window of [1, 2]) {
    expect(lastSentTo(window)).toMatchObject({
      status: { id: null, status: 'off' },
    })
  }
})

test('only the account the machine runs for changes the address, and every window hears it while off', async () => {
  const save = (publicUrl: string | null, by = account) =>
    machineHost.setPublicUrl({ account: by, publicUrl })
  await expect(save('https://mac.example.com')).rejects.toThrow('Sign in')

  await machineHost.turnOff()
  await machineHost.enable(account)
  await expect(save('https://other.example.com', nextAccount)).rejects.toThrow(
    'Sign in'
  )
  await save('https://mac.example.com')
  for (const window of [1, 2]) {
    expect(lastSentTo(window)).toMatchObject({
      status: { publicUrl: 'https://mac.example.com', status: 'off' },
    })
  }

  await save(null)
  for (const window of [1, 2]) {
    expect(lastSentTo(window)).toMatchObject({ status: { publicUrl: null } })
  }
  expect(workers).toHaveLength(0)
})

test('another account signing in without a sign-out clears the address and tells every window, even while off', async () => {
  await machineHost.turnOff()
  await machineHost.enable(account)
  await machineHost.setPublicUrl({
    account,
    publicUrl: 'https://mac.example.com',
  })

  await machineHost.enable(nextAccount)

  expect(machineHost.status()).toMatchObject({ publicUrl: null })
  for (const window of [1, 2]) {
    expect(lastSentTo(window)).toMatchObject({ status: { publicUrl: null } })
  }
  await expect(
    machineHost.setPublicUrl({ account, publicUrl: 'https://mac.example.com' })
  ).rejects.toThrow('Sign in')
  expect(workers).toHaveLength(0)
})

test('a new owner signing in while the machine runs restarts it for that owner with no address', async () => {
  const { turnedOn, worker } = await startWorker()
  worker.reply({ type: 'listening', url })
  await turnedOn
  await machineHost.setPublicUrl({
    account,
    publicUrl: 'https://mac.example.com',
  })
  workers.at(-1)?.reply({ type: 'listening', url })

  await machineHost.enable(account)
  expect(workers).toHaveLength(2)

  await machineHost.enable(nextAccount)

  expect(workers).toHaveLength(3)
  expect(workers.at(-1)?.requests[0]).toMatchObject({
    account: { account: nextAccount, kind: 'switch' },
    publicUrl: null,
    type: 'start',
  })
  expect(machineHost.status()).toMatchObject({ publicUrl: null })
  await expect(
    machineHost.setPublicUrl({ account, publicUrl: 'https://mac.example.com' })
  ).rejects.toThrow('Sign in')
})

test('a replaced session restarts the running machine with the new token, and never one turned off or another account', async () => {
  const { turnedOn, worker } = await startWorker()
  worker.reply({ type: 'listening', url })
  await turnedOn
  const renewed = { ...account, token: 'token-a2' }

  await machineHost.renew(renewed)
  expect(workers).toHaveLength(2)
  expect(workers.at(-1)?.requests[0]).toMatchObject({
    account: { account: renewed, kind: 'switch' },
    type: 'start',
  })

  await machineHost.renew(nextAccount)
  expect(workers).toHaveLength(2)

  await machineHost.turnOff()
  await machineHost.renew(renewed)
  expect(workers).toHaveLength(2)
  expect(machineHost.status()).toMatchObject({ status: 'off', turnedOff: true })
})

test('an approval asks on a window, answers the machine, and its box closes once the machine settles it unanswered', async () => {
  const { turnedOn, worker } = await startWorker()
  worker.reply({ type: 'listening', url })
  await turnedOn

  worker.reply({
    code: 'AB12',
    id: 'answered',
    label: 'Chrome',
    linked: false,
    type: 'approval',
  })
  worker.reply({
    code: 'CD34',
    id: 'expired',
    label: 'Arc',
    linked: false,
    type: 'approval',
  })
  await until(() => boxes.length === 2)
  expect(boxes.map(({ parent }) => parent)).toEqual([
    expect.objectContaining({ window: 1 }),
    expect.objectContaining({ window: 1 }),
  ])

  boxes[0]?.answer(1)
  worker.reply({ id: 'expired', type: 'settled' })
  await until(
    () =>
      boxes[1]?.signal.aborted === true &&
      worker.requests.some(({ type }) => type === 'answer')
  )

  expect(boxes[1]?.signal.aborted).toBe(true)
  expect(worker.requests.filter(({ type }) => type === 'answer')).toEqual([
    { agents: false, allowed: true, id: 'answered', type: 'answer' },
  ])

  worker.reply({
    code: 'EF56',
    id: 'open',
    label: 'Safari',
    linked: false,
    type: 'approval',
  })
  await until(() => boxes.length === 3)
  await machineHost.turnOff()
  expect(boxes[2]?.signal.aborted).toBe(true)
})

test('with no window open an approval is declined without a box', async () => {
  const { turnedOn, worker } = await startWorker()
  worker.reply({ type: 'listening', url })
  await turnedOn
  const shown = boxes.length
  windows = []
  worker.reply({
    code: 'GH78',
    id: 'windowless',
    label: 'Arc',
    linked: false,
    type: 'approval',
  })
  await until(() => worker.requests.some(({ type }) => type === 'answer'))
  windows = [1, 2]

  expect(boxes).toHaveLength(shown)
  expect(worker.requests.filter(({ type }) => type === 'answer')).toEqual([
    { agents: false, allowed: false, id: 'windowless', type: 'answer' },
  ])
  await machineHost.turnOff()
})

test('a pairing over the link gets agents only from their own unticked box', async () => {
  const { turnedOn, worker } = await startWorker()
  worker.reply({ type: 'listening', url })
  await turnedOn
  const shown = boxes.length
  const approve = async (id: string, linked: boolean, agents: boolean) => {
    worker.reply({
      code: 'AB12',
      id,
      label: 'Chrome',
      linked,
      type: 'approval',
    })
    await until(
      () => boxes.length > shown + ['queries', 'agents', 'direct'].indexOf(id)
    )
    const box = boxes.at(-1)
    box?.answer(1, agents)
    await until(() =>
      worker.requests.some((request) => 'id' in request && request.id === id)
    )
    return box?.checkboxLabel
  }

  expect(await approve('queries', true, false)).toBe(
    'Also let it chat with agents on this computer'
  )
  expect(await approve('agents', true, true)).toBeDefined()
  expect(await approve('direct', false, true)).toBeUndefined()
  expect(worker.requests.filter(({ type }) => type === 'answer')).toEqual([
    { agents: false, allowed: true, id: 'queries', type: 'answer' },
    { agents: true, allowed: true, id: 'agents', type: 'answer' },
    { agents: false, allowed: true, id: 'direct', type: 'answer' },
  ])

  worker.reply({ from: 'Arc', id: 'later', type: 'allow-agents' })
  await until(() =>
    worker.requests.some((request) => 'id' in request && request.id === 'later')
  )
  expect(devicesAsked).toEqual(['Arc'])
  expect(worker.requests.at(-1)).toEqual({
    agents: true,
    allowed: true,
    id: 'later',
    type: 'answer',
  })
  await machineHost.turnOff()
})

const prompt = (agentId: string): RemoteAgentPrompt => ({
  agentId,
  chatId: '0190a1b2-0000-7000-8000-0000000000a1',
  fresh: false,
  history: null,
  text: 'Hi',
})

test('the machine process lists and runs agents only through main, and a stop there reaches main', async () => {
  const { turnedOn, worker } = await startWorker()
  worker.reply({ type: 'listening', url })
  await turnedOn

  worker.reply({ id: 'list', type: 'list-agents' })
  worker.reply({
    from: 'Chrome',
    id: 'one',
    prompt: prompt('claude'),
    type: 'run-agent',
  })
  worker.reply({
    from: 'Chrome',
    id: 'two',
    prompt: prompt('off'),
    type: 'run-agent',
  })
  worker.reply({
    from: 'Chrome',
    id: 'three',
    prompt: prompt('hangs'),
    type: 'run-agent',
  })
  await until(
    () =>
      worker.requests.filter(({ type }) => type === 'agent-end').length === 2
  )
  worker.reply({ id: 'three', type: 'stop-agent' })
  await until(() => agentStops === 1)

  expect(worker.requests).toContainEqual({
    agentIds: ['claude'],
    id: 'list',
    type: 'agents',
  })
  expect(worker.requests).toContainEqual({
    id: 'one',
    item: answered,
    type: 'agent-item',
  })
  expect(worker.requests).toContainEqual({
    id: 'one',
    off: false,
    type: 'agent-end',
  })
  expect(worker.requests).toContainEqual({
    id: 'two',
    off: true,
    type: 'agent-end',
  })
  expect(agentTurns.map(({ from }) => from)).toEqual(['Chrome', 'Chrome'])
})
