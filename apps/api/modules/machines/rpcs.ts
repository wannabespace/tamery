import {
  Conflict,
  Forbidden,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { ChallengeMismatch } from '@tamery/shared/errors/machines'
import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, RequestLog, RateLimit } from '../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../rpc/schemas'

const UuidV7 = Schema.String.check(Schema.isUUID(7))

const Url = Schema.String.check(
  Schema.makeFilter((value: string) => URL.canParse(value), {
    expected: 'a URL',
  })
)

const Challenge = { codeChallenge: Schema.String }

const Attestation = {
  nonce: Schema.String.check(
    Schema.isPattern(z.regexes.hex),
    Schema.isMinLength(64),
    Schema.isMaxLength(64)
  ),
  origin: Url,
}

const Row = {
  createdAt: Schema.Date,
  id: Schema.String,
  updatedAt: Schema.Date,
  userId: Schema.String,
}

export const Machine = Schema.Struct({
  ...Row,
  name: Schema.String,
  seenAt: Schema.Date,
  urls: Schema.mutable(Schema.Array(Schema.String)),
})

export const ConnectionMachine = Schema.Struct({
  ...Row,
  connectionId: Schema.String,
  machineId: Schema.Union([
    Schema.Literal(TAMERY_CLOUD),
    Schema.String.pipe(
      Schema.refine(
        (id): id is MachineId => machineIdSchema.safeParse(id).success
      )
    ),
  ]),
})

export const GetSignInDevice = Rpc.make('GetSignInDevice', {
  payload: Challenge,
  success: Schema.NullOr(
    Schema.Struct({
      label: Schema.NullOr(Schema.String),
      location: Schema.NullOr(Schema.String),
    })
  ),
}).middleware(Auth)

export const ExchangeSignInChallenge = Rpc.make('ExchangeSignInChallenge', {
  error: Schema.Union([ChallengeMismatch, Forbidden]),
  payload: { ...Challenge, verifier: Schema.String },
  success: Schema.Struct({ newUser: Schema.Boolean, token: Schema.String }),
})

export const ListenSignInChallenge = Rpc.make('ListenSignInChallenge', {
  payload: Challenge,
  stream: true,
  success: Schema.Union([Schema.Struct({ ready: Schema.Boolean }), KeepAlive]),
})

export const PublishSignInChallenge = Rpc.make('PublishSignInChallenge', {
  error: NotFound,
  payload: Challenge,
}).middleware(Auth)

export const AttestMachine = Rpc.make('AttestMachine', {
  error: TooManyRequests,
  payload: Attestation,
})
  .middleware(Auth)
  .annotate(RateLimit, {
    by: 'user',
    key: 'machine-attest',
    limit: 30,
    window: '1 minute',
  })

export const VerifyMachineAttestation = Rpc.make('VerifyMachineAttestation', {
  payload: Attestation,
  success: Schema.Boolean,
}).middleware(Auth)

export const CreateConnectionMachine = Rpc.make('CreateConnectionMachine', {
  error: NotFound,
  payload: {
    connectionId: Schema.String.check(Schema.isUUID()),
    id: Schema.optionalKey(Schema.String.check(Schema.isUUID())),
    machineId: Schema.Union([
      Schema.Literal(TAMERY_CLOUD),
      Schema.String.check(Schema.isUUID()),
    ]),
  },
  success: ConnectionMachine,
}).middleware(Auth)

export const ConnectionMachineEvents = Rpc.make('ConnectionMachineEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ConnectionMachine), KeepAlive]),
}).middleware(Auth)

export const RemoveConnectionMachine = Rpc.make('RemoveConnectionMachine', {
  payload: { id: UuidV7 },
}).middleware(Auth)

export const SyncConnectionMachines = Rpc.make('SyncConnectionMachines', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(ConnectionMachine))),
}).middleware(Auth)

export const UpdateConnectionMachine = Rpc.make('UpdateConnectionMachine', {
  error: NotFound,
  payload: {
    id: UuidV7,
    machineId: Schema.Union([Schema.Literal(TAMERY_CLOUD), UuidV7]),
  },
  success: ConnectionMachine,
}).middleware(Auth)

export const MachineEvents = Rpc.make('MachineEvents', {
  stream: true,
  success: Schema.Union([SyncChange(Machine), KeepAlive]),
}).middleware(Auth)

export const RegisterMachine = Rpc.make('RegisterMachine', {
  error: Conflict,
  payload: {
    id: UuidV7,
    name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
    urls: Schema.mutable(Schema.Array(Url)).check(Schema.isMaxLength(4)),
  },
}).middleware(Auth)

export const RemoveMachine = Rpc.make('RemoveMachine', {
  payload: { id: UuidV7 },
}).middleware(Auth)

export const SyncMachines = Rpc.make('SyncMachines', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(Machine))),
}).middleware(Auth)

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
