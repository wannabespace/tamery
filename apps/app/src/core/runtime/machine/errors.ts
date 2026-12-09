import type { PairBrowser } from '@tamery/cli/src/machine/rpcs'
import { Data } from 'effect'
import type { Rpc } from 'effect/rpc'

import { getNotPairedMessage } from './not-paired'
import type { MachineRoute } from './pairing'

export type MachineInfo = Rpc.Success<typeof PairBrowser>['info']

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

export class MachineUnreachable extends Data.TaggedError('MachineUnreachable')<{
  cause: unknown
  message: string
}> {}

export class MachineForgotten extends Data.TaggedError('MachineForgotten')<{
  message: string
}> {}

export class FoundPasswordNotKept extends Data.TaggedError(
  'FoundPasswordNotKept'
) {
  override readonly message =
    "The machine couldn't keep this database's saved password. Enter it in the connection."
}

export class PairingFailed extends Data.TaggedError('PairingFailed')<{
  message: string
}> {}
