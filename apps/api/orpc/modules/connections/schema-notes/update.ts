import {
  ConnectionsRpcs,
  SchemaNotesUpdatePayload,
} from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(SchemaNotesUpdatePayload)
  .effect(function* updateHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('UpdateSchemaNote')
    return yield* handler(input, legacyCall)
  })
