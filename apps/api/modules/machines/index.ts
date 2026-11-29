import { Layer } from 'effect'

import { MachineAttestations } from './attestation'
import { ConnectionMachines } from './connection-machines'
import { Machines } from './machines'
import { SignInChallenges } from './sign-in-challenge'

export { MachineAttestations } from './attestation'
export { ConnectionMachines } from './connection-machines'
export { Machines } from './machines'
export { SignInChallenges } from './sign-in-challenge'

export const machinesLayer = ConnectionMachines.layer.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Machines.layer,
      MachineAttestations.layer,
      SignInChallenges.layer
    )
  )
)
