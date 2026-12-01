import { z } from 'zod'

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

export const sharePage = z.int().min(1).max(SHARE_MAX_PAGES)
export const shareMaxRows = z.int().min(1).max(SHARE_MAX_ROWS)

const orderDirection = z.enum(['ASC', 'DESC'])

export const shareToken = z.hex().length(64)

export const shareAccessErrors = {
  [ShareLocked.code]: ShareLocked,
  [ShareNotFound.code]: ShareNotFound,
}

export const shareUnlockErrors = {
  [ShareNotFound.code]: ShareNotFound,
  [TooManyPasswordAttempts.code]: TooManyPasswordAttempts,
  [WrongSharePassword.code]: WrongSharePassword,
}

const shareView = z.object({
  // WARN(engine): Every column of the table, which ClickHouse and SQLite bind filter values by.
  columnTypes: z.array(z.object({ id: z.string(), type: z.string() })),
  columns: z
    .array(
      z.object({
        id: z.string(),
        kind: columnKind,
        type: z.string().nullable(),
      })
    )
    .min(1),
  filters: z.array(
    activeFilter.refine((filter) => filter.ref.operator !== 'sql', {
      message: 'must be a filter other than SQL',
    })
  ),
  orderBy: z.record(z.string(), orderDirection),
  schema: z.string(),
  table: z.string(),
})

export type ShareView = z.infer<typeof shareView>

export const shareCheckInput = shareView.extend({
  dialect: z.enum(Dialect),
  resourceId: z.uuid(),
})

export const NEW_SHARE = null

export const shareSaveInput = shareView
  .extend({
    connectionResourceId: z.uuid(),
    description: z.string().nullable(),
    expiresAt: z.date().nullable(),
    id: z.uuid().optional(),
    maxRows: shareMaxRows,
    name: z.string().min(1),
    password: z.string().min(SHARE_PASSWORD_MIN_LENGTH).nullable().optional(),
    refresh: z.enum(ShareRefresh),
  })
  .transform(({ id, password, ...share }) => ({
    ...share,
    id: id ?? NEW_SHARE,
    password:
      password === undefined
        ? ({ kind: 'keep' } as const)
        : ({ kind: 'set', password } as const),
  }))

export type ShareSaveInput = z.infer<typeof shareSaveInput>
