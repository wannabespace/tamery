import {
  BillingRpcs,
  SubscriptionSeatsAddPayload,
  SubscriptionSeatsRemovePayload,
} from '~/modules/billing/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

const list = orpc.use(authMiddleware).effect(function* listHandler() {
  const handler = yield* BillingRpcs.accessHandler('ListSeats')
  return yield* handler(undefined, legacyCall)
})

const add = orpc
  .use(authMiddleware)
  .input(SubscriptionSeatsAddPayload)
  .effect(function* addHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('AddSeat')
    return yield* handler(input, legacyCall)
  })

const remove = orpc
  .use(authMiddleware)
  .input(SubscriptionSeatsRemovePayload)
  .effect(function* removeHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('RemoveSeat')
    return yield* handler(input, legacyCall)
  })

export const seats = { add, list, remove }
