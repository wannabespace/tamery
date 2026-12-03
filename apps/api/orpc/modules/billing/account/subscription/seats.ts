import { BillingRpcs, AddSeat, RemoveSeat } from '~/modules/billing/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

const list = orpc.use(authMiddleware).effect(function* listHandler() {
  const handler = yield* BillingRpcs.accessHandler('ListSeats')
  return yield* handler(undefined, legacyCall)
})

const add = orpc
  .use(authMiddleware)
  .input(AddSeat.payloadSchema)
  .effect(function* addHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('AddSeat')
    return yield* handler(input, legacyCall)
  })

const remove = orpc
  .use(authMiddleware)
  .input(RemoveSeat.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('RemoveSeat')
    return yield* handler(input, legacyCall)
  })

export const seats = { add, list, remove }
