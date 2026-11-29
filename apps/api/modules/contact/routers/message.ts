import { Schema } from 'effect'

export const message = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(4000)
)
