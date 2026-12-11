import { TooManyRequests } from '@tamery/shared/errors/http'
import { MachineOffline, MachineRefused } from '@tamery/shared/errors/machine'
import { LinkFrame, LinkRequest } from '@tamery/shared/machine-link'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, RateLimit, UserRateLimit } from '../middleware'

export const RelayMachine = makeRpc('RelayMachine', {
  error: Schema.Union([MachineOffline, MachineRefused, TooManyRequests]),
  payload: { machineId: Uuid7, request: LinkRequest },
  stream: true,
  success: LinkFrame,
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'machine-relay',
    limit: 600,
    window: '1 minute',
  })
