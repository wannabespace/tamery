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
import { RpcDefect } from '@tamery/shared/rpc'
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

const MachineInfo = Schema.Struct({
  id: Schema.String,
  installer: Schema.Literals(
    objectEntries(MACHINE_INSTALL_COMMANDS).map(([installer]) => installer)
  ),
  latestVersion: Schema.NullOr(Schema.String),
  name: Schema.String,
  protocol: Schema.Number,
  version: Schema.String,
})

export const GreetMachine = Rpc.make('GreetMachine', {
  defect: RpcDefect,
  payload: { browserId: Schema.NullOr(Schema.String), nonce: Nonce },
  success: Schema.Struct({
    ...MachineInfo.fields,
    proof: Schema.NullOr(Schema.String),
  }),
})

/** WARN(security): Anything reaching the port can send `userId` and `label`; only Tamery's check of `browserNonce` proves the request is the user's. */
export const PairBrowser = Rpc.make('PairBrowser', {
  defect: RpcDefect,
  error: Schema.Union([NotAttested, OtherAccount, PairingDeclined]),
  payload: {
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
  },
  success: Schema.Struct({
    browserId: Schema.String,
    info: MachineInfo,
    secret: Schema.String,
  }),
})

export const SaveSecrets = Rpc.make('SaveSecrets', {
  defect: RpcDefect,
  error: Schema.Union([NotFound, ...VaultErrors]),
  payload: { connectionId: ConnectionId, connectionString: ConnectionString },
}).middleware(Paired)

export const TrustHostKey = Rpc.make('TrustHostKey', {
  defect: RpcDefect,
  payload: MachineHostKey,
}).middleware(Paired)

export const UnpairBrowser = Rpc.make('UnpairBrowser', {
  defect: RpcDefect,
}).middleware(Paired)

export const FindLocalDatabases = Rpc.make('FindLocalDatabases', {
  defect: RpcDefect,
  success: Schema.Array(
    Schema.Struct({
      connectionString: Schema.String,
      hasPassword: Schema.Boolean,
      name: Schema.String,
      source: Schema.String,
      type: Schema.Enum(ConnectionType),
    })
  ),
}).middleware(Paired)

export const KeepFoundPassword = Rpc.make('KeepFoundPassword', {
  defect: RpcDefect,
  error: Schema.Union([NotFound, ...VaultErrors]),
  payload: {
    connectionId: ConnectionId,
    connectionString: ConnectionString,
    found: ConnectionString,
  },
  success: Schema.Boolean,
}).middleware(Paired)

export const ListLocalSkills = Rpc.make('ListLocalSkills', {
  defect: RpcDefect,
  success: Schema.Array(
    Schema.Struct({
      description: Schema.NullOr(Schema.String),
      instructions: Schema.String,
      kind: Schema.Literals(['command', 'skill']),
      name: Schema.String,
      path: Schema.String,
      source: Schema.Literals(['Agents', 'Claude', 'Codex']),
    })
  ),
}).middleware(Paired)

export const MachineRpcs = RpcGroup.make(
  GreetMachine,
  PairBrowser,
  SaveSecrets,
  TrustHostKey,
  UnpairBrowser,
  FindLocalDatabases,
  KeepFoundPassword,
  ListLocalSkills
)
  .merge(
    makeQueryRpcs(
      Schema.Union([
        BadRequest,
        NeedsSecrets,
        NotFound,
        Unconfirmed,
        UnknownHostKey,
        ...VaultErrors,
      ])
    ).middleware(Paired)
  )
  .middleware(Unexpected)
