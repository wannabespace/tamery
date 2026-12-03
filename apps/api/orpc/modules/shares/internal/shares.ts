import { SharesRpcs } from '~/modules/shares/rpcs'
import { ReportShare } from '~/modules/shares/rpcs/report-share'
import { ResolveShare } from '~/modules/shares/rpcs/resolve-share'
import { legacyCall, orpc } from '~/orpc'

import { proxySecretMiddleware } from './proxy-secret'

export const shares = {
  report: orpc
    .use(proxySecretMiddleware)
    .input(ReportShare.payloadSchema)
    .effect(function* reportHandler({ input }) {
      const handler = yield* SharesRpcs.accessHandler('ReportShare')
      return yield* handler(input, legacyCall)
    }),
  resolve: orpc
    .use(proxySecretMiddleware)
    .input(ResolveShare.payloadSchema)
    .effect(function* resolveHandler({ input }) {
      const handler = yield* SharesRpcs.accessHandler('ResolveShare')
      return yield* handler(input, legacyCall)
    }),
}
