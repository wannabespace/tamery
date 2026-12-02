import { describe, expect, test } from 'bun:test'

import { countRows, describeAgentCall } from './mcp'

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
      query: null,
      resource: null,
    })
    expect(
      describeAgentCall({ connectionId: 'c1', statement: 'SELECT 1' })
    ).toEqual({
      connectionId: 'c1',
      detail: null,
      query: 'SELECT 1',
      resource: null,
    })
  })

  test('falls back to the search term', () => {
    expect(describeAgentCall({ query: 'invoice' }).detail).toBe('invoice')
  })
})

describe('countRows', () => {
  test('counts read rows and affected rows across result sets', () => {
    expect(
      countRows([
        {
          affectedRows: null,
          columns: ['id'],
          rows: [[1], [2]],
          truncated: false,
        },
        { affectedRows: 5, columns: [], rows: [], truncated: false },
      ])
    ).toBe(7)
  })

  test('is null for output that is not result sets', () => {
    expect(countRows({ schemas: [] })).toBeNull()
    expect(countRows([{ id: 'c1', name: 'Prod' }])).toBeNull()
  })
})
