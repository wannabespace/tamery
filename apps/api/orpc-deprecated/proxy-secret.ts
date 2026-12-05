import { Context, Redacted } from 'effect'

import { safeEqual } from '~/lib/safe-equal'
import { orpc } from '~/orpc-deprecated'
import { ApiConfig } from '~/platform/config'

export const proxySecretMiddleware = orpc
  .errors({
    FORBIDDEN: { message: 'Invalid proxy token' },
  })
  .middleware(({ context, errors, next }) => {
    const { PROXY_SHARED_SECRET } = Context.get(
      context['effect/context'],
      ApiConfig
    )
    if (
      !safeEqual(
        context.headers.get('x-proxy-token') ?? '',
        Redacted.value(PROXY_SHARED_SECRET)
      )
    ) {
      throw errors.FORBIDDEN()
    }

    return next()
  })
