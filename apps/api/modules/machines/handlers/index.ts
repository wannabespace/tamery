import { Layer } from 'effect'

import { attestMachineHandler } from './attest-machine'
import { connectionMachineEventsHandler } from './connection-machine-events'
import { createConnectionMachineHandler } from './create-connection-machine'
import { exchangeSignInChallengeHandler } from './exchange-sign-in-challenge'
import { getMachineLinkHandler } from './get-machine-link'
import { getSignInDeviceHandler } from './get-sign-in-device'
import { getTeammateAccessHandler } from './get-teammate-access'
import { identifyMachineAttestationHandler } from './identify-machine-attestation'
import { linkMachineHandler } from './link-machine'
import { listenSignInChallengeHandler } from './listen-sign-in-challenge'
import { machineEventsHandler } from './machine-events'
import { publishSignInChallengeHandler } from './publish-sign-in-challenge'
import { pushMachineRelayHandler } from './push-machine-relay'
import { registerMachineHandler } from './register-machine'
import { relayMachineHandler } from './relay-machine'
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
  getMachineLinkHandler,
  getSignInDeviceHandler,
  getTeammateAccessHandler,
  identifyMachineAttestationHandler,
  linkMachineHandler,
  listenSignInChallengeHandler,
  machineEventsHandler,
  publishSignInChallengeHandler,
  pushMachineRelayHandler,
  registerMachineHandler,
  relayMachineHandler,
  removeConnectionMachineHandler,
  removeMachineHandler,
  syncConnectionMachinesHandler,
  syncMachinesHandler,
  updateConnectionMachineHandler,
  verifyMachineAttestationHandler
)
