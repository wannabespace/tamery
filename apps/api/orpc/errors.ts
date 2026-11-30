import type { EffectWrapOptions } from '@orpc/effect'
import { COMMON_ERROR_STATUS_MAP, ORPCError } from '@orpc/server'
import { aiBudgetStatus } from '@tamery/shared/credits'
import { Effect, Predicate } from 'effect'

import { billingErrors } from '~/modules/billing/errors'
import { chatErrors } from '~/modules/chat/errors'
import { connectionsErrors } from '~/modules/connections/errors'
import { queriesErrors } from '~/modules/queries/errors'
import { sharesErrors } from '~/modules/shares/errors'
import type { ORPCErrorTable } from '~/platform/orpc-error'

import { permissionErrors } from './permissions'

const ORPC_ERRORS: ORPCErrorTable = {
  ...billingErrors,
  ...chatErrors,
  ...connectionsErrors,
  ...permissionErrors,
  ...queriesErrors,
  ...sharesErrors,
}

// WARN: oRPC takes a response's status only from here (an unlisted code answers 400); `ERROR_STATUS` in @tamery/shared/orpc-error lists the same codes for the app.
export const ERROR_STATUS_MAP = {
  ...COMMON_ERROR_STATUS_MAP,
  ...aiBudgetStatus,
}

const toORPCError = (error: unknown, { errors }: EffectWrapOptions) => {
  const toShape =
    Predicate.hasProperty(error, '_tag') && typeof error._tag === 'string'
      ? ORPC_ERRORS[error._tag]
      : undefined
  if (!toShape) {
    return error
  }
  const { code, message } = toShape(error as never)
  return (
    errors[code]?.({ cause: error, message }) ??
    new ORPCError(code, { cause: error, message })
  )
}

export const mapTaggedErrors = <A, R>(
  effect: Effect.Effect<A, unknown, R>,
  options: EffectWrapOptions
) => Effect.mapError(effect, (failure) => toORPCError(failure, options))
