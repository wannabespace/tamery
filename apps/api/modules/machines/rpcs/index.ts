import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { AttestMachine } from './attest-machine'
import { ConnectionMachineEvents } from './connection-machine-events'
import { CreateConnectionMachine } from './create-connection-machine'
import { ExchangeSignInChallenge } from './exchange-sign-in-challenge'
import { GetSignInDevice } from './get-sign-in-device'
import { ListenSignInChallenge } from './listen-sign-in-challenge'
import { MachineEvents } from './machine-events'
import { PublishSignInChallenge } from './publish-sign-in-challenge'
import { RegisterMachine } from './register-machine'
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
  SyncMachines
).middleware(RequestLog)
