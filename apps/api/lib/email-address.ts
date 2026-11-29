import { Schema } from 'effect'

const EMAIL = /^[\w%+.-]+@[\d.A-Za-z-]+\.[A-Za-z]{2,}$/u

export const emailAddress = Schema.String.check(
  Schema.isMaxLength(254),
  Schema.isPattern(EMAIL, { expected: 'an email address' })
)
