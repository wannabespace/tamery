import type { AnyORPCError } from '@orpc/client'
import type { EffectWrapOptions } from '@orpc/effect'
import { ORPCError } from '@orpc/server'
import { Effect, Schema } from 'effect'

import type { ProxyError } from '~/errors'
import { getORPCErrorShape, ProxyErrorSchema } from '~/errors'

const isProxyError = Schema.is(ProxyErrorSchema)

export const mapTaggedErrors = <A, R>(
  effect: Effect.Effect<A, ProxyError | AnyORPCError, R>,
  { errors }: Pick<EffectWrapOptions, 'errors'>
) =>
  effect.pipe(
    Effect.mapError((failure) => {
      if (!isProxyError(failure)) {
        return failure
      }
      const { code, message } = getORPCErrorShape(failure)
      return (
        errors[code]?.({ cause: failure, message }) ??
        new ORPCError(code, { cause: failure, message })
      )
    })
  )
