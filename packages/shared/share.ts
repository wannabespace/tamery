import { type } from 'arktype'

import { columnKind } from './column-kind'
import { Dialect } from './enums/connection-type'
import { ShareRefresh } from './enums/share-refresh'
import {
  ShareLocked,
  ShareNotFound,
  TooManyPasswordAttempts,
  WrongSharePassword,
} from './errors/shares'
import { activeFilter } from './filters'

export const SHARE_PAGE_SIZE = 100
export const SHARE_MAX_PAGES = 100
export const SHARE_MAX_ROWS = SHARE_PAGE_SIZE * SHARE_MAX_PAGES
export const SHARE_PASSWORD_MIN_LENGTH = 6

export const SHARE_ROW_LIMITS = [100, 500, 1000, 5000, SHARE_MAX_ROWS] as const

export const sharePage = type(`1 <= number.integer <= ${SHARE_MAX_PAGES}`)
export const shareMaxRows = type(`1 <= number.integer <= ${SHARE_MAX_ROWS}`)

const orderDirection = type('"ASC" | "DESC"')

export const shareToken = type('string.hex == 64')

export const shareAccessErrors = {
  [ShareLocked.code]: ShareLocked,
  [ShareNotFound.code]: ShareNotFound,
}

export const shareUnlockErrors = {
  [ShareNotFound.code]: ShareNotFound,
  [TooManyPasswordAttempts.code]: TooManyPasswordAttempts,
  [WrongSharePassword.code]: WrongSharePassword,
}

const shareView = type({
  // WARN: Every column of the table, which ClickHouse and SQLite bind filter values by.
  columnTypes: type({ id: 'string', type: 'string' }).array(),
  columns: type({ id: 'string', kind: columnKind, type: 'string | null' })
    .array()
    .atLeastLength(1),
  filters: activeFilter
    .narrow(
      (filter, ctx) =>
        filter.ref.operator !== 'sql' || ctx.mustBe('a filter other than SQL')
    )
    .array(),
  orderBy: { '[string]': orderDirection },
  schema: 'string',
  table: 'string',
})

export type ShareView = typeof shareView.infer

export const shareCheckInput = shareView.merge({
  dialect: type.valueOf(Dialect),
  resourceId: 'string.uuid',
})

export const NEW_SHARE = null

export const shareSaveInput = shareView
  .merge({
    connectionResourceId: 'string.uuid',
    description: 'string | null',
    expiresAt: 'Date | null',
    'id?': 'string.uuid',
    maxRows: shareMaxRows,
    name: 'string > 0',
    'password?': `string >= ${SHARE_PASSWORD_MIN_LENGTH} | null`,
    refresh: type.valueOf(ShareRefresh),
  })
  .pipe(({ id, password, ...share }) => ({
    ...share,
    id: id ?? NEW_SHARE,
    password:
      password === undefined
        ? ({ kind: 'keep' } as const)
        : ({ kind: 'set', password } as const),
  }))
