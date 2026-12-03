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

import { Auth, RequestLog } from '../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../rpc/schemas'

const UuidV7 = Schema.String.check(Schema.isUUID(7))

const Url = Schema.String.check(
  Schema.makeFilter((value: string) => URL.canParse(value), {
    expected: 'a URL',
  })
)

export const RemovePayload = Schema.Struct({ id: UuidV7 })

export const MachinesRegisterPayload = Schema.Struct({
  id: UuidV7,
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
  urls: Schema.mutable(Schema.Array(Url)).check(Schema.isMaxLength(4)),
})

export const ConnectionMachinesCreatePayload = Schema.Struct({
  connectionId: Schema.String.check(Schema.isUUID()),
  id: Schema.optionalKey(Schema.String.check(Schema.isUUID())),
  machineId: Schema.Union([
    Schema.Literal(TAMERY_CLOUD),
    Schema.String.check(Schema.isUUID()),
  ]),
})

export const ConnectionMachinesUpdatePayload = Schema.Struct({
  id: UuidV7,
  machineId: Schema.Union([Schema.Literal(TAMERY_CLOUD), UuidV7]),
})

export const MachineAttestationPayload = Schema.Struct({
  nonce: Schema.String.check(
    Schema.isPattern(z.regexes.hex),
    Schema.isMinLength(64),
    Schema.isMaxLength(64)
  ),
  origin: Url,
})

export const ChallengePayload = Schema.Struct({ codeChallenge: Schema.String })

export const ChallengeExchangePayload = Schema.Struct({
  codeChallenge: Schema.String,
  verifier: Schema.String,
})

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

export const MachinesRpcs = RpcGroup.make(
  Rpc.make('account.challenge.device', {
    payload: ChallengePayload,
    success: Schema.NullOr(
      Schema.Struct({
        label: Schema.NullOr(Schema.String),
        location: Schema.NullOr(Schema.String),
      })
    ),
  }).middleware(Auth),
  Rpc.make('account.challenge.exchange', {
    error: Schema.Union([ChallengeMismatch, Forbidden]),
    payload: ChallengeExchangePayload,
    success: Schema.Struct({ newUser: Schema.Boolean, token: Schema.String }),
  }),
  Rpc.make('account.challenge.listen', {
    payload: ChallengePayload,
    stream: true,
    success: Schema.Union([Schema.Struct({ ready: Schema.Boolean }), KeepAlive]),
  }),
  Rpc.make('account.challenge.publish', {
    error: NotFound,
    payload: ChallengePayload,
  }).middleware(Auth),
  Rpc.make('account.machine.attest', {
    error: TooManyRequests,
    payload: MachineAttestationPayload,
  }).middleware(Auth),
  Rpc.make('account.machine.verify', {
    payload: MachineAttestationPayload,
    success: Schema.Boolean,
  }).middleware(Auth),
  Rpc.make('connectionMachines.create', {
    error: NotFound,
    payload: ConnectionMachinesCreatePayload,
    success: ConnectionMachine,
  }).middleware(Auth),
  Rpc.make('connectionMachines.events', {
    stream: true,
    success: Schema.Union([SyncChange(ConnectionMachine), KeepAlive]),
  }).middleware(Auth),
  Rpc.make('connectionMachines.remove', {
    payload: RemovePayload,
  }).middleware(Auth),
  Rpc.make('connectionMachines.sync', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(SyncChange(ConnectionMachine))),
  }).middleware(Auth),
  Rpc.make('connectionMachines.update', {
    error: NotFound,
    payload: ConnectionMachinesUpdatePayload,
    success: ConnectionMachine,
  }).middleware(Auth),
  Rpc.make('machines.events', {
    stream: true,
    success: Schema.Union([SyncChange(Machine), KeepAlive]),
  }).middleware(Auth),
  Rpc.make('machines.register', {
    error: Conflict,
    payload: MachinesRegisterPayload,
  }).middleware(Auth),
  Rpc.make('machines.remove', {
    payload: RemovePayload,
  }).middleware(Auth),
  Rpc.make('machines.sync', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(SyncChange(Machine))),
  }).middleware(Auth)
).middleware(RequestLog)
