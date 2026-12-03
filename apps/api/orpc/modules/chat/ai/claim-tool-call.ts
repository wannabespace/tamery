import { AiClaimToolCallPayload, ChatRpcs } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const claimToolCall = orpc
  .use(aiPermissionsMiddleware)
  .input(AiClaimToolCallPayload)
  .effect(function* claimToolCallHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('ClaimToolCall')
    return yield* handler(input, legacyCall)
  })
