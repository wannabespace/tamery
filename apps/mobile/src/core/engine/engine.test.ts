import { expect, test } from 'bun:test'

import { Executors } from '@tamery/connection/dialects'
import { toDriverError } from '@tamery/connection/errors/to-driver-error'
import { Executor } from '@tamery/connection/queries/executor'
import { PrivateHost } from '@tamery/proxy/errors'
import { ConnectionType, Dialect } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect, Layer, ManagedRuntime, Redacted } from 'effect'

import type { EngineTarget } from './engine'
import { Engine } from './engine'
import { PHONE_MAX_ROWS } from './limits'
import { ProxyClient } from './proxy-client'
import type { RemoteCalls } from './remote-calls'
import { MachineQueries } from './remote-calls'

const RESULT = { duration: 1, result: [] }

const setup = (
  options: {
    device?: (
      call: number
    ) => Effect.Effect<typeof RESULT, ReturnType<typeof toDriverError>>
    proxy?: (
      payload: Record<string, unknown>
    ) => Effect.Effect<unknown, unknown>
  } = {}
) => {
  const calls = {
    builds: 0,
    device: [] as Record<string, unknown>[],
    machine: [] as Record<string, unknown>[],
    proxy: [] as Record<string, unknown>[],
    steps: [] as string[],
  }
  const deviceRun = (args: Record<string, unknown>) => {
    calls.device.push(args)
    return (options.device ?? (() => Effect.succeed(RESULT)))(
      calls.device.length
    )
  }
  const proxyRun = (payload: Record<string, unknown>) => {
    calls.proxy.push(payload)
    return options.proxy?.(payload) ?? Effect.succeed(RESULT)
  }
  const step =
    <A>(name: string, answer: A) =>
    (args: Record<string, unknown>) =>
      Effect.sync(() => {
        calls.steps.push(`${name} ${JSON.stringify(args)}`)
        return answer
      })
  const executor = {
    beginTransaction: step('begin', { txId: 'tx' }),
    execute: deviceRun,
    executeTransaction: deviceRun,
    rollbackTransaction: step('rollback', undefined),
  } as unknown as typeof Executor.Service
  const proxy = {
    BeginTransaction: step('begin', { txId: 'tx' }),
    ExecuteQuery: proxyRun,
    ExecuteTransactionQuery: proxyRun,
    RollbackTransaction: step('rollback', undefined),
  } as unknown as typeof ProxyClient.Service
  const machineRun = (payload: Record<string, unknown>) => {
    calls.machine.push(payload)
    return Effect.succeed(RESULT)
  }
  const machine = {
    BeginTransaction: step('machine begin', { txId: 'mtx' }),
    CancelQuery: machineRun,
    ExecuteQuery: machineRun,
    ExecuteTransactionQuery: machineRun,
    RollbackTransaction: step('machine rollback', undefined),
  } as unknown as RemoteCalls
  const executors = Layer.effect(
    Executors,
    Effect.sync(() => {
      calls.builds += 1
      return {
        get: () => Layer.succeed(Executor, executor),
      } as unknown as typeof Executors.Service
    })
  )
  const runtime = ManagedRuntime.make(
    Engine.layerWith(executors).pipe(
      Layer.provide([
        Layer.succeed(ProxyClient, proxy),
        Layer.succeed(MachineQueries, { calls: () => machine }),
      ])
    )
  )
  const run = <A, E>(
    use: (engine: typeof Engine.Service) => Effect.Effect<A, E>
  ) =>
    runtime.runPromise(
      Effect.andThen(Engine, use).pipe(
        Effect.match({
          onFailure: (failure) => ({ failure }),
          onSuccess: (success) => ({ success }),
        })
      )
    )
  return { calls, run }
}

const target = (
  overrides: Partial<EngineTarget> & { string?: string } = {}
): EngineTarget => ({
  connectionId: 'c1',
  connectionString: Redacted.make(
    overrides.string ?? 'postgresql://u:p@db.example.com/app'
  ),
  syncType: SyncType.Cloud,
  type: ConnectionType.Postgres,
  ...overrides,
})

const dead = () =>
  Effect.fail(toDriverError(Dialect.Postgres, new Error('read ECONNRESET')))

const answers =
  (...outcomes: (typeof RESULT | 'dead')[]) =>
  (call: number) => {
    const outcome = outcomes[call - 1]
    return outcome === 'dead' || outcome === undefined
      ? dead()
      : Effect.succeed(outcome)
  }

test('a phone engine runs on the device with the phone row cap and never reaches the proxy', async () => {
  const { calls, run } = setup()
  const outcome = await run((engine) =>
    engine.execute(target({ resourceName: 'other' }), {
      maxRows: 50_000,
      query: 'select 1',
    })
  )
  expect(outcome).toEqual({ success: RESULT })
  expect(calls.device).toHaveLength(1)
  expect(calls.device[0]).toMatchObject({
    connectionString: 'postgresql://u:p@db.example.com/other',
    maxRows: PHONE_MAX_ROWS,
  })
  expect(calls.proxy).toHaveLength(0)
})

test('the row cap applies when the caller names none', async () => {
  const { calls, run } = setup()
  await run((engine) => engine.execute(target(), { query: 'select 1' }))
  expect(calls.device[0]).toMatchObject({ maxRows: PHONE_MAX_ROWS })
})

test('a Full MongoDB connection goes through the proxy by id, never by string', async () => {
  const { calls, run } = setup()
  const outcome = await run((engine) =>
    engine.execute(
      target({
        resourceName: 'shop',
        string: 'mongodb://u:p@db.example.com/test',
        type: ConnectionType.MongoDB,
      }),
      { query: 'db.users.find()' }
    )
  )
  expect(outcome).toEqual({ success: RESULT })
  expect(calls.device).toHaveLength(0)
  expect(calls.proxy).toHaveLength(1)
  expect(calls.proxy[0]).toMatchObject({
    connectionId: 'c1',
    dialect: Dialect.MongoDB,
    maxRows: PHONE_MAX_ROWS,
    resourceName: 'shop',
  })
  expect(JSON.stringify(calls.proxy[0])).not.toContain('u:p@')
})

test('a connection the cloud cannot open is refused before any call', async () => {
  const { calls, run } = setup()
  const metadataOnly = await run((engine) =>
    engine.execute(
      target({
        string: 'mongodb://u:p@db.example.com/test',
        syncType: SyncType.CloudWithoutConnectionString,
        type: ConnectionType.MongoDB,
      }),
      { query: 'x' }
    )
  )
  expect(metadataOnly).toMatchObject({
    failure: { _tag: 'NotOnPhone', reason: 'engine' },
  })
  expect(calls.proxy).toHaveLength(0)
})

test('a private certificate is refused before the driver opens a socket', async () => {
  const { calls, run } = setup()
  const outcome = await run((engine) =>
    engine.execute(
      target({
        string:
          'postgresql://u:p@db.example.com/app?sslmode=verify-full&sslrootcert=/ca.pem',
      }),
      { query: 'select 1' }
    )
  )
  expect(outcome).toMatchObject({
    failure: { _tag: 'PrivateCertificateUnsupported', params: ['sslrootcert'] },
  })
  expect(calls.device).toHaveLength(0)
})

test('a device failure fails the call: it never falls back to the proxy', async () => {
  const { calls, run } = setup({
    device: () =>
      Effect.fail(
        toDriverError(
          Dialect.Postgres,
          new Error('syntax error at or near "selec"')
        )
      ),
  })
  const outcome = await run((engine) =>
    engine.execute(target(), { query: 'selec 1' })
  )
  expect(outcome).toMatchObject({
    failure: {
      _tag: 'DriverFailure',
      message: 'syntax error at or near "selec"',
    },
  })
  expect(calls.device).toHaveLength(1)
  expect(calls.proxy).toHaveLength(0)
})

test('a read on a pool that once answered finds a dead socket: fresh connections, one more run', async () => {
  const { calls, run } = setup({ device: answers(RESULT, 'dead', RESULT) })
  await run((engine) => engine.execute(target(), { query: 'select 1' }))
  const outcome = await run((engine) =>
    engine.execute(target(), { query: 'select * from users' })
  )
  expect(outcome).toEqual({ success: RESULT })
  expect(calls.device).toHaveLength(3)
  expect(calls.builds).toBe(2)
})

test('a connection that never answered is not retried: its failure is the answer', async () => {
  const { calls, run } = setup({ device: answers('dead', RESULT) })
  const outcome = await run((engine) =>
    engine.execute(target(), { query: 'select 1' })
  )
  expect(outcome).toMatchObject({ failure: { _tag: 'ConnectionFailed' } })
  expect(calls.device).toHaveLength(1)
  expect(calls.builds).toBe(1)
})

test('a read that fails again after the retry answers with the first failure', async () => {
  const { calls, run } = setup({
    device: answers(RESULT, 'dead', 'dead', RESULT),
  })
  await run((engine) => engine.execute(target(), { query: 'select 1' }))
  const outcome = await run((engine) =>
    engine.execute(target(), { query: 'select 1' })
  )
  expect(outcome).toMatchObject({ failure: { _tag: 'ConnectionFailed' } })
  expect(calls.device).toHaveLength(3)
})

test('a write never retries: its response may be lost after it committed', async () => {
  const { calls, run } = setup({ device: answers(RESULT, 'dead', RESULT) })
  await run((engine) => engine.execute(target(), { query: 'select 1' }))
  const outcome = await run((engine) =>
    engine.execute(target(), { query: 'delete from users where id = 1' })
  )
  expect(outcome).toMatchObject({ failure: { _tag: 'ConnectionFailed' } })
  expect(calls.device).toHaveLength(2)
  expect(calls.builds).toBe(1)
})

test('a reset opens fresh connections for the next call', async () => {
  const { calls, run } = setup()
  await run((engine) => engine.reset)
  expect(calls.builds).toBe(2)
})

test('the proxy answers with the driver error a device would', async () => {
  const failure = toDriverError(
    Dialect.MSSQL,
    new Error('Login failed for user')
  )
  const { run } = setup({
    proxy: () => Effect.fail({ _tag: 'DriverFailed', failure }),
  })
  const outcome = await run((engine) =>
    engine.execute(
      target({
        string: 'sqlserver://u:p@db.example.com/app',
        type: ConnectionType.MSSQL,
      }),
      { query: 'select 1' }
    )
  )
  expect(outcome).toEqual({ failure })
})

test("a refusal from the proxy reaches the caller with the proxy's tag as its reason", async () => {
  const { run } = setup({ proxy: () => Effect.fail(new PrivateHost()) })
  const outcome = await run((engine) =>
    engine.execute(
      target({
        string: 'sqlserver://u:p@db.example.com/app',
        type: ConnectionType.MSSQL,
      }),
      { query: 'select 1' }
    )
  )
  expect(outcome).toMatchObject({
    failure: { _tag: 'ProxyRefused', reason: 'PrivateHost' },
  })
})

test('a read nobody confirmed runs on the device in a read-only transaction that rolls back', async () => {
  const { calls, run } = setup()
  const outcome = await run((engine) =>
    engine.execute(target({ resourceName: 'app' }), {
      query: 'select f()',
      readOnly: true,
    })
  )
  expect(outcome).toEqual({ success: RESULT })
  expect(calls.steps).toEqual([
    'begin {"accessMode":"read only","connectionString":"postgresql://u:p@db.example.com/app"}',
    'rollback {"txId":"tx"}',
  ])
  expect(calls.device[0]).toMatchObject({ query: 'select f()', txId: 'tx' })
})

test('a read-only transaction rolls back when its statement fails', async () => {
  const { calls, run } = setup({
    device: () =>
      Effect.fail(
        toDriverError(
          Dialect.Postgres,
          new Error('cannot execute DELETE in a read-only transaction')
        )
      ),
  })
  const outcome = await run((engine) =>
    engine.execute(target(), { query: 'select f()', readOnly: true })
  )
  expect(outcome).toMatchObject({ failure: { _tag: 'DriverFailure' } })
  expect(calls.steps.at(-1)).toBe('rollback {"txId":"tx"}')
})

test('a read nobody confirmed goes through the proxy in a read-only transaction that rolls back', async () => {
  const { calls, run } = setup()
  const outcome = await run((engine) =>
    engine.execute(
      target({
        string: 'sqlserver://u:p@db.example.com/app',
        type: ConnectionType.MSSQL,
      }),
      { query: 'select 1', readOnly: true }
    )
  )
  expect(outcome).toEqual({ success: RESULT })
  expect(calls.steps).toEqual([
    'begin {"connectionId":"c1","dialect":"mssql","accessMode":"read only"}',
    'rollback {"dialect":"mssql","txId":"tx"}',
  ])
  expect(calls.proxy[0]).toMatchObject({ query: 'select 1', txId: 'tx' })
  expect(JSON.stringify(calls.steps)).not.toContain('u:p@')
})

const PAIRING = {
  browserId: 'b1',
  key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  machineId: 'm1',
  name: 'Work laptop',
  secret: 'secret',
}

test('a connection that runs on a machine goes there by id: never a string, the device or the proxy', async () => {
  const { calls, run } = setup()
  const outcome = await run((engine) =>
    engine.execute(
      {
        connectionId: 'c1',
        machine: PAIRING,
        resourceName: null,
        type: ConnectionType.MongoDB,
      },
      { query: 'db.users.find()' }
    )
  )
  expect(outcome).toEqual({ success: RESULT })
  expect(calls.machine).toEqual([
    {
      connectionId: 'c1',
      dialect: Dialect.MongoDB,
      maxRows: PHONE_MAX_ROWS,
      query: 'db.users.find()',
      queryId: undefined,
      resourceName: null,
      values: undefined,
    },
  ])
  expect(calls.device).toHaveLength(0)
  expect(calls.proxy).toHaveLength(0)
})

test('a read nobody confirmed runs on the machine in a read-only transaction that rolls back', async () => {
  const { calls, run } = setup()
  await run((engine) =>
    engine.execute(
      { connectionId: 'c1', machine: PAIRING, type: ConnectionType.Postgres },
      { query: 'select 1', readOnly: true }
    )
  )
  expect(calls.steps).toEqual([
    `machine begin ${JSON.stringify({ connectionId: 'c1', dialect: Dialect.Postgres, accessMode: 'read only' })}`,
    `machine rollback ${JSON.stringify({ dialect: Dialect.Postgres, txId: 'mtx' })}`,
  ])
  expect(calls.machine[0]).toMatchObject({ txId: 'mtx' })
})
