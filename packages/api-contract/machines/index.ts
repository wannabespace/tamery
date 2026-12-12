import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../middleware'
import { AttestMachine } from './attest-machine'
import { ConnectionMachineEvents } from './connection-machine-events'
import { CreateConnectionMachine } from './create-connection-machine'
import { ExchangeSignInChallenge } from './exchange-sign-in-challenge'
import { GetMachineLink } from './get-machine-link'
import { GetSignInDevice } from './get-sign-in-device'
import { GetTeammateAccess } from './get-teammate-access'
import { IdentifyMachineAttestation } from './identify-machine-attestation'
import { LinkMachine } from './link-machine'
import { ListenSignInChallenge } from './listen-sign-in-challenge'
import { MachineEvents } from './machine-events'
import { PublishSignInChallenge } from './publish-sign-in-challenge'
import { PushMachineRelay } from './push-machine-relay'
import { RegisterMachine } from './register-machine'
import { RelayMachine } from './relay-machine'
import { RemoveConnectionMachine } from './remove-connection-machine'
import { RemoveMachine } from './remove-machine'
import { SyncConnectionMachines } from './sync-connection-machines'
import { SyncMachines } from './sync-machines'
import { UpdateConnectionMachine } from './update-connection-machine'
import { VerifyMachineAttestation } from './verify-machine-attestation'

export const MachinesRpcs = RpcGroup.make(
  GetSignInDevice,
  ExchangeSignInChallenge,
  ListenSignInChallenge,
  PublishSignInChallenge,
  AttestMachine,
  VerifyMachineAttestation,
  CreateConnectionMachine,
  ConnectionMachineEvents,
  RemoveConnectionMachine,
  SyncConnectionMachines,
  UpdateConnectionMachine,
  MachineEvents,
  RegisterMachine,
  RemoveMachine,
  SyncMachines,
  GetMachineLink,
  LinkMachine,
  PushMachineRelay,
  RelayMachine,
  IdentifyMachineAttestation,
  GetTeammateAccess
).middleware(RequestLog)
