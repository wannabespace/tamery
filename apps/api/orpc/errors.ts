import type { EffectWrapOptions } from '@orpc/effect'
import { ORPCError } from '@orpc/server'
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
