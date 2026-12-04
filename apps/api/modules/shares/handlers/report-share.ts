import { Effect } from 'effect'

import { SharesRpcs } from '../rpcs'
import { Shares } from '../shares'

export const reportShareHandler = SharesRpcs.toLayerHandler(
  'ReportShare',
  Effect.gen(function* makeReportShare() {
    const shares = yield* Shares
    return ({ failing, id }) => Effect.asVoid(shares.setFailing(id, failing))
  })
)
