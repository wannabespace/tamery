import { Effect } from 'effect'

import { ShareAccess } from '../../access'
import type { SharesReportPayload, SharesResolvePayload } from '../../rpcs'
import { Shares } from '../../shares'

export const report = Effect.fn('internal.shares.report')(function* report(
  input: typeof SharesReportPayload.Type
) {
  const service = yield* Shares
  yield* service.setFailing(input.id, input.failing)
})

export const resolve = Effect.fn('internal.shares.resolve')(function* resolve(
  input: typeof SharesResolvePayload.Type
) {
  const access = yield* ShareAccess
  return yield* access.resolve(input)
})
