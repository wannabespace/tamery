import type { InferClientOutputs } from '@orpc/client'
import type { MachineRouter } from '@tamery/cli/src/machine/router'
import { Data } from 'effect'

import { getNotPairedMessage } from './not-paired'
import type { MachineRoute } from './pairing'

export type MachineInfo =
  InferClientOutputs<MachineRouter>['machine']['pair']['info']

export type MachineTrouble =
  | { info: MachineInfo; state: 'outdated' }
  | { reason: 'denied' | 'stopped'; state: 'unreachable' }

export class MachineError extends Data.TaggedError('MachineError')<{
  machineName: string
  message: string
  status: MachineTrouble
}> {}

export class MachineNotPairedError extends Data.TaggedError(
  'MachineNotPairedError'
)<{ route: MachineRoute }> {
  override get message() {
    return getNotPairedMessage(this.route.name)
  }
}

export class UnconfirmedConnectionError extends Data.TaggedError(
  'UnconfirmedConnectionError'
)<{ connectionId: string; message: string }> {}

export class PairingFailed extends Data.TaggedError('PairingFailed')<{
  message: string
}> {}
