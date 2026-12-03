import { Schema } from 'effect'

import { ChatRpcs, ChatsUpdatePayload } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(aiPermissionsMiddleware)
  .input(
    Schema.Struct({
      ...ChatsUpdatePayload.fields,
      compactAt: Schema.optional(Schema.NullOr(Schema.Int)),
      pinnedAt: Schema.optional(Schema.NullOr(Schema.Date)),
      title: Schema.optional(Schema.NullOr(Schema.String)),
    })
  )
  .effect(function* updateHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('UpdateChat')
    return yield* handler(input, legacyCall)
  })
