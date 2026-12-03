import { makeQueryRpcs } from '@tamery/query-proxy/rpcs'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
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
import { MACHINE_INSTALL_COMMANDS } from '@tamery/shared/machine'
import { objectEntries } from '@tamery/shared/utils'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Paired, Unexpected } from './middleware'
import { printable } from './printable'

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

export const MachineInfo = Schema.Struct({
  id: Schema.String,
  installer: Schema.Literals(
    objectEntries(MACHINE_INSTALL_COMMANDS).map(([installer]) => installer)
  ),
  latestVersion: Schema.NullOr(Schema.String),
  name: Schema.String,
  protocol: Schema.Number,
  version: Schema.String,
})

export const FoundDatabase = Schema.Struct({
  connectionString: Schema.String,
  hasPassword: Schema.Boolean,
  name: Schema.String,
  source: Schema.String,
  type: Schema.Enum(ConnectionType),
})

export const LocalSkill = Schema.Struct({
  description: Schema.NullOr(Schema.String),
  instructions: Schema.String,
  kind: Schema.Literals(['command', 'skill']),
  name: Schema.String,
  path: Schema.String,
  source: Schema.Literals(['Agents', 'Claude', 'Codex']),
})

export const MachineRpcs = RpcGroup.make(
  Rpc.make('machine.hello', {
    payload: HelloPayload,
    success: Schema.Struct({
      ...MachineInfo.fields,
      proof: Schema.NullOr(Schema.String),
    }),
  }),
  Rpc.make('machine.pair', {
    error: Schema.Union([NotAttested, OtherAccount, PairingDeclined]),
    payload: PairPayload,
    success: Schema.Struct({
      browserId: Schema.String,
      info: MachineInfo,
      secret: Schema.String,
    }),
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
    success: Schema.Array(FoundDatabase),
  }).middleware(Paired),
  Rpc.make('localDatabases.keepPassword', {
    error: Schema.Union([NotFound, ...VaultErrors]),
    payload: KeepPasswordPayload,
    success: Schema.Boolean,
  }).middleware(Paired),
  Rpc.make('localSkills.list', {
    success: Schema.Array(LocalSkill),
  }).middleware(Paired)
)
  .merge(makeQueryRpcs(QueryErrors).middleware(Paired))
  .middleware(Unexpected)
