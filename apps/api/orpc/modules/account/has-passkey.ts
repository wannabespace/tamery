import { AccountRpcs, HasPasskeyPayload } from '~/modules/account/rpcs'
import { legacyCall, orpc } from '~/orpc'

export const hasPasskey = orpc
  .input(HasPasskeyPayload)
  .effect(function* hasPasskeyHandler({ input }) {
    const handler = yield* AccountRpcs.accessHandler('HasPasskey')
    return yield* handler(input, legacyCall)
  })
