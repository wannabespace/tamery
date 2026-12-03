import {
  ConnectionMachinesCreatePayload,
  MachinesRpcs,
} from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(ConnectionMachinesCreatePayload)
  .effect(function* createHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('CreateConnectionMachine')
    return yield* handler(input, legacyCall)
  })
