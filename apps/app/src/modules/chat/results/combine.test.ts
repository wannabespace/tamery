import { expect, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { MCP_MAX_ROWS } from '@tamery/shared/ai/mcp'
import { Effect } from 'effect'

import { combineResults as combine } from './combine'

const combineResults = (...args: Parameters<typeof combine>) =>
  Effect.runPromise(combine(...args))

const result = (
  toolCallId: string,
  columns: string[],
  rows: unknown[][]
): AppUIMessage['parts'][number] => ({
  input: { connectionId: 'c', resource: null, statement: 'select' },
  output: [{ affectedRows: null, columns, rows, truncated: false }],
  state: 'output-available',
  toolCallId,
  type: 'tool-query',
})

const messages: AppUIMessage[] = [
  {
    id: 'answer',
    parts: [
      result(
        'customers',
        ['id', 'name'],
        [
          [1, 'Ada'],
          [2, 'Bohdan'],
        ]
      ),
      result(
        'orders',
        ['customer_id', 'total'],
        [
          [1, 10],
          [1, 5],
          [2, 7],
        ]
      ),
    ],
    role: 'assistant',
  },
]

test('joins result sets from two queries in SQLite', async () => {
  const [set] = await combineResults(messages, {
    inputs: [
      { name: 'c', toolCallId: 'customers' },
      { name: 'o', toolCallId: 'orders' },
    ],
    statement:
      'select c.name, sum(o.total) as spent from c join o on o.customer_id = c.id group by c.name order by spent desc',
  })
  expect(set?.columns).toEqual(['name', 'spent'])
  expect(set?.rows).toEqual([
    ['Ada', 15],
    ['Bohdan', 7],
  ])
})

test('stops reading a result at the row cap', async () => {
  const [set] = await combineResults(messages, {
    inputs: [],
    statement:
      'with recursive r(n) as (select 1 union all select n + 1 from r) select n from r',
  })
  expect(set?.rows).toHaveLength(MCP_MAX_ROWS)
  expect(set?.truncated).toBe(true)
})

test('stops a statement that runs past the time limit', async () => {
  await expect(
    combineResults(messages, {
      inputs: [],
      statement:
        'with recursive r(n) as (select 1 union all select n + 1 from r) select count(*) from r',
    })
  ).rejects.toThrow('ran longer than')
}, 10_000)

test('a statement that fails keeps its own error', async () => {
  await expect(
    combineResults(messages, { inputs: [], statement: 'select from' })
  ).rejects.toThrow('syntax error')
})
