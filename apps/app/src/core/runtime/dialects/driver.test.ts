import { beforeEach, expect, mock, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { machineIdSchema } from '@tamery/shared/machine'
import { Effect, Exit, Fiber, Layer, ManagedRuntime } from 'effect'
import { sql } from 'kysely'
import { clearMemoizeCache, getCacheStore } from 'memoza'

import type { MachineRoute } from '../machine/pairing'

const machineCall = () =>
  mock((_input: object) => Promise.resolve({ duration: 0, result: [] }))
const machine = {
  BeginTransaction: mock(() => Promise.resolve({ txId: 'tx' })),
  CancelQuery: mock((_input: object) => Promise.resolve()),
  ExecuteQuery: machineCall(),
  ExecuteTransactionQuery: machineCall(),
}
const unanswered = Promise.withResolvers<never>().promise
const cloud = {
  CancelQuery: mock(() => unanswered),
  ExecuteQuery: machineCall(),
  ExecuteTransactionQuery: machineCall(),
}
const effects = (calls: Record<string, (input: object) => Promise<unknown>>) =>
  Object.fromEntries(
    Object.entries(calls).map(([name, call]) => [
      name,
      (input: object) =>
        Effect.tryPromise({
          catch: (failure) => failure,
          try: () => call(input),
        }),
    ])
  )
const pairing = {
  browserId: 'browser',
  machineId: machineIdSchema.parse('machine'),
  name: 'valerii-mbp',
  secret: 'secret',
  url: 'http://127.0.0.1:26380',
}
const state: { inCloud: boolean; route: MachineRoute | null } = {
  inCloud: false,
  route: null,
}

mock.module('~/core/collections', () => ({
  getCollections: () => ({
    connectionsCollection: new Map([
      [
        'connection',
        { isPasswordExists: true, syncType: SyncType.CloudWithoutSecrets },
      ],
    ]),
    connectionsResourcesCollection: new Map([
      ['resource', { connectionId: 'connection', name: 'shop' }],
    ]),
  }),
}))
mock.module('~/core/connection/diagnosis', () => ({
  reportConnectionFailure: () => {},
}))
mock.module('~/core/runtime/machine/machine', () => ({
  machine: { client: () => effects(machine) },
}))
mock.module('~/core/runtime/machine/pairing', () => ({
  CLOUD: 'cloud',
  THIS_COMPUTER: 'this-computer',
  defaultRunsOn: () => (window.electron ? 'this-computer' : 'cloud'),
  getConnectionRunsOn: () =>
    state.inCloud
      ? 'cloud'
      : (state.route?.machineId ??
        (window.electron ? 'this-computer' : 'cloud')),
  getMachineRouteById: (runsOn: string) =>
    state.route?.machineId === runsOn ? state.route : null,
}))
Object.assign(globalThis, { window: {} })
mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))

const { ProxyClient } = await import('~/core/api/proxy-client')
const { QueryTransport } = await import('./transport')
mock.module('~/core/runtime/runtime', () => ({
  runtime: ManagedRuntime.make(
    Layer.mergeAll(
      QueryTransport.layer,
      Layer.succeed(ProxyClient, effects(cloud) as never)
    )
  ),
}))

const { canOpenConnection, fetchingConfig } =
  await import('~/core/connection/fetching-config')
const { runtime } = await import('~/core/runtime/runtime')
const { createDialectProvider, createStatementRunner } =
  await import('./driver')
const { dialects } = await import('./index')

const paired: MachineRoute = {
  asks: null,
  isTeammate: false,
  machineId: pairing.machineId,
  name: pairing.name,
  pairing,
}
const select = { query: 'SELECT 1', values: [] }

beforeEach(() => {
  state.inCloud = false
  state.route = null
  for (const call of [...Object.values(machine), ...Object.values(cloud)]) {
    call.mockClear()
  }
})

test('a paired browser sends the machine ids, never a connection string', async () => {
  state.route = paired
  const connectionString = 'postgres://user@localhost/shop'
  await runtime.runPromise(
    createDialectProvider(Dialect.Postgres, {
      connectionString,
      resourceId: 'resource',
    }).execute(select)
  )
  await runtime.runPromise(
    createDialectProvider(Dialect.Postgres, {
      connectionId: 'connection',
      connectionString,
    }).execute(select)
  )

  expect(machine.ExecuteQuery.mock.calls.map(([input]) => input)).toEqual([
    {
      connectionId: 'connection',
      dialect: Dialect.Postgres,
      resourceName: 'shop',
      ...select,
    },
    {
      connectionId: 'connection',
      dialect: Dialect.Postgres,
      resourceName: null,
      ...select,
    },
  ])
  expect(cloud.ExecuteQuery).not.toHaveBeenCalled()
})

test('the form tests no string on a machine, which runs saved connections only', () => {
  expect(
    fetchingConfig(null, {
      connectionString: null,
      draft: true,
      machine: paired,
      runsOn: paired.machineId,
    }).reason
  ).toStartWith('Saved connections run on valerii-mbp')
})

test('a connection on a teammate’s machine this browser has not connected still opens, so its Connect is reachable', () => {
  const notConnected = fetchingConfig(
    { isPasswordExists: true, syncType: SyncType.CloudWithoutSecrets },
    {
      connectionString: null,
      machine: { ...paired, isTeammate: true, pairing: null },
      runsOn: paired.machineId,
    }
  )
  expect(notConnected.canSend).toBe(false)
  expect(canOpenConnection(notConnected)).toBe(true)
})

test('a connection the machine asked secrets for waits for them instead of falling back to the cloud', () => {
  state.route = { ...paired, asks: ['password'] }
  expect(() =>
    runtime.runSync(
      createDialectProvider(Dialect.Postgres, {
        connectionString: 'postgres://user@db.example.com/shop',
        resourceId: 'resource',
      }).execute(select)
    )
  ).toThrow('Enter the password')
  expect(machine.ExecuteQuery).not.toHaveBeenCalled()
  expect(cloud.ExecuteQuery).not.toHaveBeenCalled()
})

test('a transaction stays on the machine that opened it', async () => {
  state.route = paired
  const provider = createDialectProvider(Dialect.Postgres, {
    connectionString: 'postgres://user@localhost/shop',
    resourceId: 'resource',
  })
  const { txId } = await runtime.runPromise(provider.beginTransaction({}))
  state.route = null
  await runtime.runPromise(provider.executeTransaction({ txId, ...select }))
  expect(machine.ExecuteTransactionQuery).toHaveBeenCalledTimes(1)
  expect(cloud.ExecuteTransactionQuery).not.toHaveBeenCalled()
})

test('dialect caches reuse equal inputs with fresh log callbacks', async () => {
  for (const factory of Object.values(dialects)) {
    clearMemoizeCache(factory)
    const options = {
      connectionString: 'postgres://user:password@localhost/db',
    }
    const first = factory({ ...options, log: mock() })
    const second = factory({ ...options, log: mock() })
    expect(second).toBe(first)
    expect(getCacheStore(factory)?.cache.size).toBe(1)
    clearMemoizeCache(factory)
  }
  state.route = paired
  const log = mock()
  const db = dialects.postgres({
    connectionString: 'postgres://user:password@localhost/db',
    log,
    resourceId: 'resource',
  })
  await sql`SELECT 1`.execute(db)
  expect(log).toHaveBeenCalledTimes(1)
})

const sshString =
  'postgres://user:password@db.internal/db?ssh_host=bastion&ssh_auth=key&ssh_key=secret'

test('an SSH connection runs on the machine by id, its string never sent', async () => {
  state.route = paired
  await runtime.runPromise(
    createDialectProvider(Dialect.Postgres, {
      connectionString: sshString,
      resourceId: 'resource',
    }).execute(select)
  )
  expect(machine.ExecuteQuery).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(machine.ExecuteQuery.mock.calls)).not.toContain(
    'ssh_key'
  )
  expect(cloud.ExecuteQuery).not.toHaveBeenCalled()
})

test('without a machine, the web app never sends an SSH connection string anywhere', () => {
  expect(() =>
    runtime.runSync(
      createDialectProvider(Dialect.Postgres, {
        connectionString: sshString,
        resourceId: 'resource',
      }).execute(select)
    )
  ).toThrow('SSH tunnels run in the Tamery desktop app or through')
  expect(machine.ExecuteQuery).not.toHaveBeenCalled()
  expect(cloud.ExecuteQuery).not.toHaveBeenCalled()
})

const publicString = 'postgres://user:password@db.example.com/shop'
const onDesktop = async (run: () => Promise<unknown>) => {
  const execute = mock((_input: object) =>
    Promise.resolve({ success: { duration: 0, result: [] } })
  )
  Object.assign(window, { electron: { query: { postgres: { execute } } } })
  try {
    await run()
  } finally {
    Reflect.deleteProperty(window, 'electron')
  }
  return execute
}

const testOnDesktop = (runsOn: 'cloud' | 'this-computer') =>
  onDesktop(() =>
    runtime.runPromise(
      createDialectProvider(Dialect.Postgres, {
        connectionString: publicString,
        runsOn,
      }).execute(select)
    )
  )

test('on desktop a string under test runs in the cloud only when Runs on says so', async () => {
  expect(await testOnDesktop('this-computer')).toHaveBeenCalledTimes(1)
  expect(cloud.ExecuteQuery).not.toHaveBeenCalled()
  expect(await testOnDesktop('cloud')).not.toHaveBeenCalled()
  expect(cloud.ExecuteQuery).toHaveBeenCalledTimes(1)
})

test('on desktop a connection the cloud cannot reach fails there instead of running on this computer', async () => {
  state.inCloud = true
  const execute = await onDesktop(async () => {
    expect(() =>
      runtime.runSync(
        createDialectProvider(Dialect.Postgres, {
          connectionId: 'connection',
          connectionString: publicString,
        }).execute(select)
      )
    ).toThrow('Tamery Cloud cannot reach this connection')
    await Promise.resolve()
  })
  expect(execute).not.toHaveBeenCalled()
  expect(cloud.ExecuteQuery).not.toHaveBeenCalled()
})

test('a run pinned to where it started keeps going there after Runs on changes', async () => {
  state.route = paired
  const pinned = (runsOn: 'this-computer' | typeof paired.machineId) =>
    runtime.runPromise(
      createDialectProvider(Dialect.Postgres, {
        connectionString: publicString,
        resourceId: 'resource',
        runsOn,
      }).execute(select)
    )

  state.inCloud = true
  await pinned(paired.machineId)
  state.inCloud = false
  const electron = await onDesktop(() => pinned('this-computer'))

  expect(machine.ExecuteQuery).toHaveBeenCalledTimes(1)
  expect(electron).toHaveBeenCalledTimes(1)
  expect(cloud.ExecuteQuery).not.toHaveBeenCalled()
})

test('Stop ends with the statement it cancelled, even while the cancel request hangs', async () => {
  const statement = Promise.withResolvers<{ duration: number; result: [] }>()
  const started = Promise.withResolvers<undefined>()
  const cancelled = Promise.withResolvers<undefined>()
  const finished = mock()
  cloud.ExecuteQuery.mockImplementationOnce(() => {
    started.resolve(undefined)
    return statement.promise
  })
  cloud.CancelQuery.mockImplementationOnce(() => {
    cancelled.resolve(undefined)
    return unanswered
  })
  const run = runtime.runFork(
    createStatementRunner(Dialect.Postgres, {
      connectionString: publicString,
      log: () => finished,
    }).run({ ...select, queryId: 'query' }, null)
  )
  await started.promise
  const stopped = runtime.runPromise(Fiber.interrupt(run))
  await cancelled.promise
  statement.resolve({ duration: 0, result: [] })
  await stopped
  expect(finished.mock.calls).toEqual([
    [Exit.succeed({ duration: 0, result: [] })],
  ])
})

test('a stopped run retries a failed cancel', async () => {
  state.route = paired
  const statement = Promise.withResolvers<{ duration: number; result: [] }>()
  machine.ExecuteQuery.mockImplementationOnce(() => statement.promise)
  machine.CancelQuery.mockImplementationOnce(() =>
    Promise.reject(new Error('cancel failed'))
  ).mockImplementationOnce(() => {
    statement.reject(new Error('canceling statement due to user request'))
    return Promise.resolve()
  })
  const controller = new AbortController()
  const running = runtime.runPromise(
    createStatementRunner(Dialect.Postgres, {
      connectionString: publicString,
      resourceId: 'resource',
    }).run({ ...select, queryId: 'q' }, null),
    { signal: controller.signal }
  )
  await Bun.sleep(0)
  controller.abort()

  await expect(running).rejects.toThrow()
  expect(machine.CancelQuery).toHaveBeenCalledTimes(2)
})
