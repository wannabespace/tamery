import { BillingRpcs, UsageRecordPayload } from '~/modules/billing/rpcs'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const get = orpc
  .use(permissionsMiddleware)
  .effect(function* getHandler() {
    const handler = yield* BillingRpcs.accessHandler('GetUsage')
    return yield* handler(undefined, legacyCall)
  })

export const record = orpc
  .use(permissionsMiddleware)
  .input(UsageRecordPayload)
  .effect(function* recordHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('RecordUsage')
    return yield* handler(input, legacyCall)
  })
