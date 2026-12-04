import { Schema } from 'effect'
import { z } from 'zod'

export const Uuid = Schema.String.check(Schema.isUUID())

export const Uuid7 = Schema.String.check(Schema.isUUID(7))

export const limited = (max: number) =>
  Schema.String.check(Schema.isMaxLength(max))

export const NullableString = Schema.optionalKey(Schema.NullOr(Schema.String))

export const Email = Schema.String.check(
  Schema.isPattern(z.regexes.email, { message: 'Invalid email address' }),
  Schema.isMaxLength(254)
)

export const Url = Schema.String.check(
  Schema.makeFilter((value: string) => URL.canParse(value), {
    expected: 'a URL',
  })
)

export const RowFields = {
  createdAt: Schema.Date,
  id: Schema.String,
  updatedAt: Schema.Date,
}

export const SyncChange = <S extends Schema.Top>(value: S) =>
  Schema.Union([
    Schema.Struct({ type: Schema.Literals(['insert', 'update']), value }),
    Schema.Struct({ key: Schema.String, type: Schema.Literal('delete') }),
  ])

export const SyncPayload = Schema.Array(
  Schema.Struct({ id: Uuid7, updatedAt: Schema.Date })
)
