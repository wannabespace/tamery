import { ChatRpcs } from '~/modules/chat/rpcs'
import { ClaimToolCall } from '~/modules/chat/rpcs/claim-tool-call'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const claimToolCall = orpc
  .use(aiPermissionsMiddleware)
  .input(ClaimToolCall.payloadSchema)
  .effect(function* claimToolCallHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('ClaimToolCall')
    return yield* handler(input, legacyCall)
  })
