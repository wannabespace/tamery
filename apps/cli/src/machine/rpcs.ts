import { makeQueryRpcs } from '@tamery/query-proxy/rpcs'
import { BadRequest, NotFound } from '@tamery/shared/errors/http'
import {
  KeychainRefused,
  MachineHostKey,
  MachineKeyLost,
  NeedsSecrets,
  NotAttested,
  OtherAccount,
  PairingDeclined,
  Unconfirmed,
  UnknownHostKey,
  VaultUnreadable,
} from '@tamery/shared/errors/machine'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Paired, Unexpected } from './middleware'
import { printable } from './printable'
import type * as handlers from './router'

const HEX_64 = /^[\dA-Fa-f]{64}$/u
const MAX_LABEL_LENGTH = 100

const Nonce = Schema.String.check(Schema.isPattern(HEX_64))
const ConnectionId = Schema.String.check(Schema.isUUID(7))
const ConnectionString = Schema.String.check(Schema.isMinLength(1))

const VaultErrors = [KeychainRefused, MachineKeyLost, VaultUnreadable] as const

export const QueryErrors = Schema.Union([
  BadRequest,
  NeedsSecrets,
  NotFound,
  Unconfirmed,
  UnknownHostKey,
  ...VaultErrors,
])

export const HelloPayload = Schema.Struct({
  browserId: Schema.NullOr(Schema.String),
  nonce: Nonce,
})

/** WARN(security): Anything reaching the port can send `userId` and `label`; only Tamery's check of `browserNonce` proves the request is the user's. */
export const PairPayload = Schema.Struct({
  browserNonce: Nonce,
  label: Schema.String.check(Schema.isMaxLength(MAX_LABEL_LENGTH)).pipe(
    Schema.decodeTo(
      Schema.String,
      SchemaTransformation.transform({
        decode: printable,
        encode: (label) => label,
      })
    )
  ),
  nonce: Nonce,
  userId: Schema.String,
})

export const SaveSecretsPayload = Schema.Struct({
  connectionId: ConnectionId,
  connectionString: ConnectionString,
})

export const KeepPasswordPayload = Schema.Struct({
  connectionId: ConnectionId,
  connectionString: ConnectionString,
  found: ConnectionString,
})

export const MachineRpcs = RpcGroup.make(
  Rpc.make('machine.hello', {
    payload: HelloPayload,
    success: Output<Handled<typeof handlers.hello>>(),
  }),
  Rpc.make('machine.pair', {
    error: Schema.Union([NotAttested, OtherAccount, PairingDeclined]),
    payload: PairPayload,
    success: Output<Handled<typeof handlers.pair>>(),
  }),
  Rpc.make('machine.saveSecrets', {
    error: Schema.Union([NotFound, ...VaultErrors]),
    payload: SaveSecretsPayload,
  }).middleware(Paired),
  Rpc.make('machine.trustHostKey', { payload: MachineHostKey }).middleware(
    Paired
  ),
  Rpc.make('machine.unpair').middleware(Paired),
  Rpc.make('localDatabases.find', {
    success: Output<Handled<typeof handlers.findLocalDatabases>>(),
  }).middleware(Paired),
  Rpc.make('localDatabases.keepPassword', {
    error: Schema.Union([NotFound, ...VaultErrors]),
    payload: KeepPasswordPayload,
    success: Schema.Boolean,
  }).middleware(Paired),
  Rpc.make('localSkills.list', {
    success: Output<Handled<typeof handlers.listLocalSkills>>(),
  }).middleware(Paired)
)
  .merge(makeQueryRpcs(QueryErrors).middleware(Paired))
  .middleware(Unexpected)
