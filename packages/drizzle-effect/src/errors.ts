import { EffectDrizzleQueryError } from 'drizzle-orm/effect-core'
import { Cause } from 'effect'
import { DatabaseError } from 'pg'

const LOCK_NOT_AVAILABLE = '55P03'

export const databaseError = (defect: unknown) => {
  const failure =
    defect instanceof EffectDrizzleQueryError && Cause.isCause(defect.cause)
      ? Cause.squash(defect.cause)
      : defect
  return failure instanceof DatabaseError ? failure : null
}

export const isLockTimeout = (defect: unknown) =>
  databaseError(defect)?.code === LOCK_NOT_AVAILABLE
