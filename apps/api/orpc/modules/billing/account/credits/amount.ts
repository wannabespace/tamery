import { CREDIT_TOP_UP } from '@tamery/shared/credits'
import { Schema } from 'effect'

export const topUpAmount = Schema.Int.check(
  Schema.isBetween({ maximum: CREDIT_TOP_UP.max, minimum: CREDIT_TOP_UP.min })
)
