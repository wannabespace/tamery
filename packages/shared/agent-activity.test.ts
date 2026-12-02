import { describe, expect, test } from 'bun:test'

import { Effect, Exit, Fiber } from 'effect'
import { TestClock } from 'effect/testing'

import type { AgentCallInput } from './agent-activity'
import {
  clipAgentCall,
  countRows,
  describeAgentCall,
  logAgentCall,
} from './agent-activity'

const set = (
  overrides: Partial<{
    affectedRows: number | null
    columns: string[]
    rows: unknown[][]
    truncated: boolean
  }>
) => ({
  affectedRows: null,
  columns: [],
  rows: [],
  truncated: false,
  ...overrides,
})

describe('describeAgentCall', () => {
  test('names a column by its path and keeps the statement apart', () => {
    expect(
      describeAgentCall({
        column: 'status',
        connectionId: 'c1',
        resource: null,
        schema: 'public',
        table: 'orders',
      })
    ).toEqual({
      connectionId: 'c1',
      detail: 'public.orders.status',
      resource: null,
      statement: null,
    })
    expect(
      describeAgentCall({ connectionId: 'c1', statement: 'SELECT 1' })
    ).toEqual({
      connectionId: 'c1',
      detail: null,
      resource: null,
      statement: 'SELECT 1',
    })
  })

  test('keeps a search term as the detail, never as the statement', () => {
    expect(describeAgentCall({ query: 'invoice' })).toMatchObject({
      detail: 'invoice',
      statement: null,
    })
  })

  test('never takes keys it does not name, such as a connection string', () => {
    expect(
      describeAgentCall({ connectionString: 'postgres://u:p@h/db' })
    ).toEqual({
      connectionId: null,
      detail: null,
      resource: null,
      statement: null,
    })
  })
})

describe('countRows', () => {
  test('counts the rows a query read, marking a cut result', () => {
    expect(
      countRows('query', [set({ columns: ['id'], rows: [[1], [2]] })])
    ).toEqual({ count: 2, more: false })
    expect(
      countRows('query', [
        set({ columns: ['id'], rows: [[1]], truncated: true }),
      ])
    ).toEqual({ count: 1, more: true })
  })

  test('counts only the changed rows of a change that also reads', () => {
    expect(
      countRows('execute', [
        set({}),
        set({ affectedRows: 5 }),
        set({ columns: ['id'], rows: [[1], [2], [3]] }),
        set({}),
      ])
    ).toEqual({ count: 5, more: false })
  })

  test('counts returned rows of a change that reports no row count', () => {
    expect(
      countRows('execute', [
        set({ columns: ['id'], rows: [[1]], truncated: true }),
      ])
    ).toEqual({ count: 1, more: true })
  })

  test('is unknown when no set says how many rows it touched', () => {
    expect(countRows('execute', [set({})])).toBeNull()
    expect(countRows('query', [set({})])).toBeNull()
  })

  test('is unknown for tools that do not return rows', () => {
    expect(
      countRows('explain', [set({ columns: ['plan'], rows: [[1], [2]] })])
    ).toBeNull()
    expect(countRows('list_connections', [])).toBeNull()
    expect(countRows('list_tables', { schemas: [] })).toBeNull()
  })
})

describe('clipAgentCall', () => {
  test('cuts a long statement and error so one call cannot grow the log', () => {
    const call: AgentCallInput = {
      connection: null,
      detail: null,
      durationMs: 1,
      error: 'e'.repeat(10_000),
      resource: null,
      rows: null,
      statement: `INSERT INTO t VALUES ${'(1),'.repeat(100_000)}`,
      tool: 'execute',
    }
    const clipped = clipAgentCall(call)
    expect(clipped.statement?.length).toBeLessThan(16_010)
    expect(clipped.statement?.endsWith('…')).toBe(true)
    expect(clipped.error?.length).toBeLessThan(2010)
  })
})

const log = <A, E>(
  run: Effect.Effect<A, E>,
  options: {
    ranFor?: (value: A) => { durationMs: number; output: unknown }
    record?: (call: AgentCallInput) => Effect.Effect<unknown, unknown>
    tool?: AgentCallInput['tool']
  } = {}
) => {
  const recorded: AgentCallInput[] = []
  const logged = logAgentCall(run, {
    args: { connectionId: 'c1', statement: 'select 1' },
    connection: (id) =>
      Effect.succeed({ id, label: 'prod', name: 'Shop', type: null }),
    ranFor: options.ranFor,
    record:
      options.record ??
      ((call) =>
        Effect.sync(() => {
          recorded.push(call)
        })),
    tool: options.tool ?? 'query',
  })
  return { logged, recorded }
}

describe('logAgentCall', () => {
  test('records the rows, the time it ran and the connection as it was', async () => {
    const { logged, recorded } = log(
      Effect.as(Effect.sleep('250 millis'), [
        set({ columns: ['id'], rows: [[1]] }),
      ])
    )
    await Effect.runPromise(
      Effect.gen(function* run() {
        const fiber = yield* Effect.forkChild(logged)
        yield* TestClock.adjust('250 millis')
        yield* Fiber.join(fiber)
      }).pipe(Effect.provide(TestClock.layer()))
    )
    expect(recorded).toEqual([
      {
        connection: { id: 'c1', label: 'prod', name: 'Shop', type: null },
        detail: null,
        durationMs: 250,
        error: null,
        resource: null,
        rows: { count: 1, more: false },
        statement: 'select 1',
        tool: 'query',
      },
    ])
  })

  test('takes the run time the caller measured, leaving out an approval wait', async () => {
    const { logged, recorded } = log(
      Effect.succeed({ durationMs: 12, output: [set({ affectedRows: 3 })] }),
      { ranFor: (ran) => ran, tool: 'execute' }
    )
    await Effect.runPromise(logged)
    expect(recorded[0]).toMatchObject({
      durationMs: 12,
      rows: { count: 3, more: false },
    })
  })

  test('records a failure with its message and no duration', async () => {
    const { logged, recorded } = log(
      Effect.fail(new Error('The user declined to run this statement.'))
    )
    expect(Exit.isFailure(await Effect.runPromiseExit(logged))).toBe(true)
    expect(recorded[0]).toMatchObject({
      durationMs: null,
      error: 'The user declined to run this statement.',
      rows: null,
    })
  })

  test('records a call stopped before it finished', async () => {
    const { logged, recorded } = log(Effect.never)
    await Effect.runPromise(
      Effect.gen(function* run() {
        const fiber = yield* Effect.forkChild(logged)
        yield* Effect.yieldNow
        yield* Fiber.interrupt(fiber)
      })
    )
    expect(recorded[0]).toMatchObject({
      error: 'Stopped before it finished.',
    })
  })

  test('a log write that fails never fails the call', async () => {
    const { logged } = log(Effect.succeed('ok'), {
      record: () => Effect.fail(new Error('disk full')),
    })
    expect(await Effect.runPromise(logged)).toBe('ok')
  })
})
