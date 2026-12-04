import { Effect, Option, Schema, SchemaGetter, SchemaIssue } from 'effect'
import { z } from 'zod'

import { columnKind } from './column-kind'
import { Dialect } from './enums/connection-type'
import { ShareRefresh } from './enums/share-refresh'
import { schemaStatus } from './errors/http'
import {
  ShareLocked,
  ShareNotFound,
  TooManyPasswordAttempts,
  WrongSharePassword,
} from './errors/shares'
import { activeFilter, FILTER_OPERATORS, FILTERS_LIST } from './filters'
import { jsonEncoded } from './rpc'

export const SHARE_PAGE_SIZE = 100
export const SHARE_MAX_PAGES = 100
export const SHARE_MAX_ROWS = SHARE_PAGE_SIZE * SHARE_MAX_PAGES
export const SHARE_PASSWORD_MIN_LENGTH = 6

export const SHARE_ROW_LIMITS = [100, 500, 1000, 5000, SHARE_MAX_ROWS] as const

export const sharePage = z.int().min(1).max(SHARE_MAX_PAGES)
export const shareMaxRows = z.int().min(1).max(SHARE_MAX_ROWS)

const orderDirection = z.enum(['ASC', 'DESC'])

export const shareToken = z.hex().length(64)

export const ShareAccessError = Schema.Union([ShareLocked, ShareNotFound])

export const ShareUnlockError = Schema.Union([
  ShareNotFound,
  TooManyPasswordAttempts,
  WrongSharePassword,
])

const legacyError = (
  error: Schema.Top & (new () => { readonly message: string })
) => ({ message: new error().message, status: schemaStatus(error) })

export const shareAccessErrors = {
  LOCKED: legacyError(ShareLocked),
  NOT_FOUND: legacyError(ShareNotFound),
}

export const shareUnlockErrors = {
  NOT_FOUND: legacyError(ShareNotFound),
  TOO_MANY_ATTEMPTS: legacyError(TooManyPasswordAttempts),
  WRONG_PASSWORD: legacyError(WrongSharePassword),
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

const Uuid = Schema.String.check(Schema.isUUID())

// WARN(security): Only the operator is read: the rest of `ref` decides how values reach SQL, so it is always the canonical filter.
const ShareFilterRef = Schema.Struct({ operator: Schema.String }).pipe(
  Schema.decodeTo(
    Schema.Struct({
      hasValue: Schema.optional(Schema.Boolean),
      isArray: Schema.optional(Schema.Boolean),
      label: Schema.String,
      operator: Schema.Literals(FILTER_OPERATORS),
      symbol: Schema.String,
    }),
    {
      decode: SchemaGetter.transformEffect(({ operator }) => {
        const filter = FILTERS_LIST.find((known) => known.operator === operator)
        return filter
          ? Effect.succeed(filter)
          : Effect.fail(
              new SchemaIssue.InvalidValue(
                { message: 'must be a filter other than SQL' },
                operator
              )
            )
      }),
      encode: SchemaGetter.transform(({ operator }) => ({ operator })),
    }
  )
)

/** WARN(security): One schema for the proxy's check and `SaveShare`, so a view that passes one passes the other. */
export const ShareViewFields = {
  columnTypes: Schema.mutable(
    Schema.Array(Schema.Struct({ id: Schema.String, type: Schema.String }))
  ),
  columns: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        kind: Schema.Literals(columnKind.options),
        type: Schema.NullOr(Schema.String),
      })
    )
  ).check(Schema.isMinLength(1)),
  filters: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        column: Schema.String,
        disabled: Schema.optional(Schema.Boolean),
        path: Schema.optional(
          Schema.mutable(
            Schema.Array(Schema.Union([Schema.String, Schema.Number]))
          )
        ),
        ref: ShareFilterRef,
        values: jsonEncoded(Schema.mutable(Schema.Array(Schema.Unknown))),
        via: Schema.optional(
          Schema.Struct({
            key: Schema.String,
            schema: Schema.String,
            table: Schema.String,
            target: Schema.String,
          })
        ),
      })
    )
  ),
  orderBy: Schema.Record(Schema.String, Schema.Literals(['ASC', 'DESC'])),
  schema: Schema.String,
  table: Schema.String,
}

export const ShareSavePayload = Schema.Struct({
  ...ShareViewFields,
  connectionResourceId: Uuid,
  description: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.Date),
  id: Schema.optionalKey(Uuid).pipe(
    Schema.decodeTo(Schema.NullOr(Schema.String), {
      decode: SchemaGetter.transformOptional((id) =>
        Option.some(Option.getOrElse(id, () => NEW_SHARE))
      ),
      encode: SchemaGetter.transformOptional((id) =>
        id.pipe(Option.flatMap(Option.fromNullishOr))
      ),
    })
  ),
  maxRows: Schema.Number.check(
    Schema.isInt(),
    Schema.isGreaterThanOrEqualTo(1),
    Schema.isLessThanOrEqualTo(SHARE_MAX_ROWS)
  ),
  name: Schema.NonEmptyString,
  password: Schema.optionalKey(
    Schema.NullOr(
      Schema.String.check(Schema.isMinLength(SHARE_PASSWORD_MIN_LENGTH))
    )
  ).pipe(
    Schema.decodeTo(
      Schema.Union([
        Schema.Struct({ kind: Schema.Literal('keep') }),
        Schema.Struct({
          kind: Schema.Literal('set'),
          password: Schema.NullOr(Schema.String),
        }),
      ]),
      {
        decode: SchemaGetter.transformOptional((password) =>
          Option.some(
            Option.match(password, {
              onNone: () => ({ kind: 'keep' as const }),
              onSome: (set) => ({ kind: 'set' as const, password: set }),
            })
          )
        ),
        encode: SchemaGetter.transformOptional((password) =>
          password.pipe(
            Option.flatMap((change) =>
              change.kind === 'set'
                ? Option.some(change.password)
                : Option.none()
            )
          )
        ),
      }
    )
  ),
  refresh: Schema.Enum(ShareRefresh),
})

export type ShareSaveInput = typeof ShareSavePayload.Type
