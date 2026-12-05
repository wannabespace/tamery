import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { Attestation } from './schemas'

export const VerifyMachineAttestation = makeRpc('VerifyMachineAttestation', {
  payload: Attestation,
  success: Schema.Boolean,
}).middleware(Auth)
