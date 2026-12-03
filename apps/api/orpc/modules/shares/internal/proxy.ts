import { SharesRpcs } from '~/modules/shares/rpcs'
import { ResolveConnectionString } from '~/modules/shares/rpcs/resolve-connection-string'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

import { proxySecretMiddleware } from './proxy-secret'

export const proxy = {
  resolveConnectionString: orpc
    .use(proxySecretMiddleware)
    .use(authMiddleware)
    .input(ResolveConnectionString.payloadSchema)
    .effect(function* resolveConnectionStringHandler({ input }) {
      const handler = yield* SharesRpcs.accessHandler('ResolveConnectionString')
      return yield* handler(input, legacyCall)
    }),
}
