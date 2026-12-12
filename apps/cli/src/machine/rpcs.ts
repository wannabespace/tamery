import { makeQueryRpcs } from '@tamery/query-proxy/rpcs'
import {
  RemoteAgentItemSchema,
  RemoteAgentPromptSchema,
} from '@tamery/shared/ai/remote-agent'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { BadRequest, NotFound } from '@tamery/shared/errors/http'
import {
  AgentsNotAllowed,
  AgentsOff,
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
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { objectEntries } from '@tamery/shared/utils'
import { Schema, SchemaTransformation } from 'effect'
import { RpcGroup } from 'effect/rpc'

import { Paired, Unexpected } from './middleware'
import { MAX_LABEL_LENGTH, printable } from './printable'

const HEX_64 = /^[\dA-Fa-f]{64}$/u

const Nonce = Schema.String.check(Schema.isPattern(HEX_64))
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

export const GreetMachine = makeRpc('GreetMachine', {
  payload: { browserId: Schema.NullOr(Schema.String), nonce: Nonce },
  success: Schema.Struct({
    ...MachineInfo.fields,
    proof: Schema.NullOr(Schema.String),
  }),
})

/** WARN(security): Over the link the browser commits to its nonce before the machine sends its own, so a relay cannot steer both codes to match. */
export const OfferPairing = makeRpc('OfferPairing', {
  error: PairingDeclined,
  payload: { commitment: Nonce },
  success: Schema.Struct({ machineNonce: Nonce }),
})

/** WARN(security): Anything reaching the port can send `userId` and `label`; only Tamery's check of `browserNonce` proves the request is the user's. */
export const PairBrowser = makeRpc('PairBrowser', {
  error: Schema.Union([NotAttested, NotFound, OtherAccount, PairingDeclined]),
  payload: {
    browserNonce: Nonce,
    /** WARN(security): Over the link the code's nonce is never `browserNonce`, which Tamery sees when the browser attests it. */
    codeNonce: Schema.optional(Nonce),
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

export const SaveSecrets = makeRpc('SaveSecrets', {
  error: Schema.Union([NotFound, ...VaultErrors]),
  payload: { connectionId: Uuid7, connectionString: ConnectionString },
}).middleware(Paired)

export const TrustHostKey = makeRpc('TrustHostKey', {
  payload: MachineHostKey,
}).middleware(Paired)

export const UnpairBrowser = makeRpc('UnpairBrowser', {}).middleware(Paired)

export const ShareConnection = makeRpc('ShareConnection', {
  payload: { connectionId: Uuid7, shared: Schema.Boolean },
}).middleware(Paired)

export const FindLocalDatabases = makeRpc('FindLocalDatabases', {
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

export const KeepFoundPassword = makeRpc('KeepFoundPassword', {
  error: Schema.Union([NotFound, ...VaultErrors]),
  payload: {
    connectionId: Uuid7,
    connectionString: ConnectionString,
    found: ConnectionString,
  },
  success: Schema.Boolean,
}).middleware(Paired)

export const ListLocalSkills = makeRpc('ListLocalSkills', {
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

/** WARN(security): False unless the user allows it at this computer, which is asked in its own box. */
export const AllowMachineAgents = makeRpc('AllowMachineAgents', {
  error: AgentsOff,
  success: Schema.Boolean,
}).middleware(Paired)

export const ForgetMachineAgents = makeRpc(
  'ForgetMachineAgents',
  {}
).middleware(Paired)

/** WARN(contract): Null when this machine runs no agents for other devices: the CLI, or a desktop app where the user turned that off. */
export const ListMachineAgents = makeRpc('ListMachineAgents', {
  error: AgentsNotAllowed,
  success: Schema.NullOr(Schema.Array(Schema.String)),
}).middleware(Paired)

/** WARN(security): The prompt and every update travel sealed over the link; only the computer running the agent decides its asks. */
export const RunMachineAgent = makeRpc('RunMachineAgent', {
  error: Schema.Union([AgentsNotAllowed, AgentsOff]),
  payload: RemoteAgentPromptSchema.fields,
  stream: true,
  success: RemoteAgentItemSchema,
}).middleware(Paired)

const QueryRpcs = makeQueryRpcs(
  Schema.Union([
    BadRequest,
    NeedsSecrets,
    NotFound,
    Unconfirmed,
    UnknownHostKey,
    ...VaultErrors,
  ])
).middleware(Paired)

/** WARN(security): All a teammate's browser may call; which connections it runs is checked per call. */
export const TEAMMATE_RPCS: ReadonlySet<string> = new Set([
  ...QueryRpcs.requests.keys(),
  UnpairBrowser._tag,
])

export const MachineRpcs = RpcGroup.make(
  GreetMachine,
  OfferPairing,
  PairBrowser,
  SaveSecrets,
  TrustHostKey,
  UnpairBrowser,
  ShareConnection,
  FindLocalDatabases,
  KeepFoundPassword,
  ListLocalSkills,
  AllowMachineAgents,
  ForgetMachineAgents,
  ListMachineAgents,
  RunMachineAgent
)
  .merge(QueryRpcs)
  .middleware(Unexpected)
