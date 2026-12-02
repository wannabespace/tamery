import { Context } from 'effect'

import { isProxyRequest } from '~/lib/safe-equal'
import { orpc } from '~/orpc'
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
    if (!isProxyRequest(context.headers, PROXY_SHARED_SECRET)) {
      throw errors.FORBIDDEN()
    }

    return next()
  })
