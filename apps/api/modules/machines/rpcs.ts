import {
  Conflict,
  Forbidden,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { ChallengeMismatch } from '@tamery/shared/errors/machines'
import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, RequestLog } from '../../rpc/middleware'
import { SyncPayload } from '../../rpc/schemas'
import type * as challenge from './routers/account/challenge'
import type * as machine from './routers/account/machine'
import type * as connectionMachines from './routers/connection-machines'
import type * as machines from './routers/machines'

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

export const MachinesRpcs = RpcGroup.make(
  Rpc.make('account.challenge.device', {
    payload: ChallengePayload,
    success: Output<Handled<typeof challenge.device>>(),
  }).middleware(Auth),
  Rpc.make('account.challenge.exchange', {
    error: Schema.Union([ChallengeMismatch, Forbidden]),
    payload: ChallengeExchangePayload,
    success: Output<Handled<typeof challenge.exchange>>(),
  }),
  Rpc.make('account.challenge.listen', {
    payload: ChallengePayload,
    stream: true,
    success: Output<Handled<typeof challenge.listen>>(),
  }),
  Rpc.make('account.challenge.publish', {
    error: NotFound,
    payload: ChallengePayload,
    success: Output<Handled<typeof challenge.publish>>(),
  }).middleware(Auth),
  Rpc.make('account.machine.attest', {
    error: TooManyRequests,
    payload: MachineAttestationPayload,
    success: Output<Handled<typeof machine.attest>>(),
  }).middleware(Auth),
  Rpc.make('account.machine.verify', {
    payload: MachineAttestationPayload,
    success: Output<Handled<typeof machine.verify>>(),
  }).middleware(Auth),
  Rpc.make('connectionMachines.create', {
    error: NotFound,
    payload: ConnectionMachinesCreatePayload,
    success: Output<Handled<typeof connectionMachines.create>>(),
  }).middleware(Auth),
  Rpc.make('connectionMachines.events', {
    stream: true,
    success: Output<Handled<typeof connectionMachines.events>>(),
  }).middleware(Auth),
  Rpc.make('connectionMachines.remove', {
    payload: RemovePayload,
    success: Output<Handled<typeof connectionMachines.remove>>(),
  }).middleware(Auth),
  Rpc.make('connectionMachines.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof connectionMachines.sync>>(),
  }).middleware(Auth),
  Rpc.make('connectionMachines.update', {
    error: NotFound,
    payload: ConnectionMachinesUpdatePayload,
    success: Output<Handled<typeof connectionMachines.update>>(),
  }).middleware(Auth),
  Rpc.make('machines.events', {
    stream: true,
    success: Output<Handled<typeof machines.events>>(),
  }).middleware(Auth),
  Rpc.make('machines.register', {
    error: Conflict,
    payload: MachinesRegisterPayload,
    success: Output<Handled<typeof machines.register>>(),
  }).middleware(Auth),
  Rpc.make('machines.remove', {
    payload: RemovePayload,
    success: Output<Handled<typeof machines.remove>>(),
  }).middleware(Auth),
  Rpc.make('machines.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof machines.sync>>(),
  }).middleware(Auth)
).middleware(RequestLog)
