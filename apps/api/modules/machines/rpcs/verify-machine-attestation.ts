import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Attestation } from './schemas'

export const VerifyMachineAttestation = Rpc.make('VerifyMachineAttestation', {
  defect: RpcDefect,
  payload: Attestation,
  success: Schema.Boolean,
}).middleware(Auth)
