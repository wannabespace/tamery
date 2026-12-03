import {
  ConnectionMachinesUpdatePayload,
  MachinesRpcs,
} from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(ConnectionMachinesUpdatePayload)
  .effect(function* updateHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('UpdateConnectionMachine')
    return yield* handler(input, legacyCall)
  })
