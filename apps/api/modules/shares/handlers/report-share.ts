import { SharesRpcs } from '@tamery/api-contract/shares'
import { Effect } from 'effect'

import { Shares } from '../shares'

export const reportShareHandler = SharesRpcs.toLayerHandler(
  'ReportShare',
  Effect.gen(function* makeReportShare() {
    const shares = yield* Shares
    return ({ failing, id }) => Effect.asVoid(shares.setFailing(id, failing))
  })
)
