import { Schema } from 'effect'
import { z } from 'zod'

export const Uuid = Schema.String.check(Schema.isUUID())

export const Uuid7 = Schema.String.check(Schema.isUUID(7))

export const limited = (max: number) =>
  Schema.String.check(Schema.isMaxLength(max))

export const Hex64 = Schema.String.check(
  Schema.isPattern(z.regexes.hex),
  Schema.isMinLength(64),
  Schema.isMaxLength(64)
)

export const NullableString = Schema.optional(Schema.NullOr(Schema.String))

export const Email = Schema.String.check(
  Schema.isPattern(z.regexes.email, { message: 'Invalid email address' }),
  Schema.isMaxLength(254)
)

export const Url = Schema.String.check(
  Schema.makeFilter((value: string) => URL.canParse(value), {
    expected: 'a URL',
  })
)
