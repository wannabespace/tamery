import { expect, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import { FILTERS_LIST } from '@tamery/shared/filters'
import { ShareSavePayload } from '@tamery/shared/share'
import { Schema } from 'effect'

import { SharesCheckPayload } from './rpcs'

test('a filter built apart from the list passes the proxy check exactly when it passes saving', () => {
  const [filter] = FILTERS_LIST
  const view = {
    columnTypes: [{ id: 'name', type: 'text' }],
    columns: [{ id: 'name', kind: 'text' as const, type: 'text' }],
    filters: [{ column: 'name', ref: { ...filter }, values: ['a'] }],
    orderBy: {},
    schema: 'public',
    table: 'users',
  }
  const resourceId = '0195b1a8-7c2e-7000-8000-000000000002'
  expect(() =>
    Schema.encodeUnknownSync(SharesCheckPayload)({
      ...view,
      dialect: Dialect.Postgres,
      resourceId,
    })
  ).not.toThrow()
  expect(() =>
    Schema.encodeUnknownSync(ShareSavePayload)({
      ...view,
      connectionResourceId: resourceId,
      description: null,
      expiresAt: null,
      id: null,
      maxRows: 100,
      name: 'Users',
      password: { kind: 'keep' },
      refresh: ShareRefresh.Hour,
    })
  ).not.toThrow()
})
