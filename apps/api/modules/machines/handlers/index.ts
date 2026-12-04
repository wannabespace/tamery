import { Layer } from 'effect'

import { attestMachineHandler } from './attest-machine'
import { connectionMachineEventsHandler } from './connection-machine-events'
import { createConnectionMachineHandler } from './create-connection-machine'
import { exchangeSignInChallengeHandler } from './exchange-sign-in-challenge'
import { getSignInDeviceHandler } from './get-sign-in-device'
import { listenSignInChallengeHandler } from './listen-sign-in-challenge'
import { machineEventsHandler } from './machine-events'
import { publishSignInChallengeHandler } from './publish-sign-in-challenge'
import { registerMachineHandler } from './register-machine'
import { removeConnectionMachineHandler } from './remove-connection-machine'
import { removeMachineHandler } from './remove-machine'
import { syncConnectionMachinesHandler } from './sync-connection-machines'
import { syncMachinesHandler } from './sync-machines'
import { updateConnectionMachineHandler } from './update-connection-machine'
import { verifyMachineAttestationHandler } from './verify-machine-attestation'

export const machinesHandlers = Layer.mergeAll(
  attestMachineHandler,
  connectionMachineEventsHandler,
  createConnectionMachineHandler,
  exchangeSignInChallengeHandler,
  getSignInDeviceHandler,
  listenSignInChallengeHandler,
  machineEventsHandler,
  publishSignInChallengeHandler,
  registerMachineHandler,
  removeConnectionMachineHandler,
  removeMachineHandler,
  syncConnectionMachinesHandler,
  syncMachinesHandler,
  updateConnectionMachineHandler,
  verifyMachineAttestationHandler
)
