import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { Attestation } from './schemas'

export const VerifyMachineAttestation = makeRpc('VerifyMachineAttestation', {
  payload: Attestation,
  success: Schema.Boolean,
}).middleware(Auth)
