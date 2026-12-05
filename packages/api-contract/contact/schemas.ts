import { Schema } from 'effect'

export const Message = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(4000)
)
