import { MachineOffline, MachineRefused } from '@tamery/shared/errors/machine'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { LinkFrame, LinkRequest } from './schemas'

export const RelayMachine = makeRpc('RelayMachine', {
  error: Schema.Union([MachineOffline, MachineRefused]),
  payload: { machineId: Uuid7, request: LinkRequest },
  stream: true,
  success: LinkFrame,
}).middleware(Auth)
