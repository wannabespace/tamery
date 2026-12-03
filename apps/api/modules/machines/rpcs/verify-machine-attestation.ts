import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Attestation } from './attest-machine'

export const VerifyMachineAttestation = Rpc.make('VerifyMachineAttestation', {
  payload: Attestation,
  success: Schema.Boolean,
}).middleware(Auth)
