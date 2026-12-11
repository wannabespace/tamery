import { log } from '@clack/prompts'
import { toDriverError } from '@tamery/connection/errors/to-driver-error'
import { forwarding } from '@tamery/connection/forwarding'
import { connectionSecrets } from '@tamery/connection/secrets'
import { queryHandlers, toDriverFailed } from '@tamery/query-proxy'
import type { ConnectionInput } from '@tamery/query-proxy'
import { localSkills } from '@tamery/shared/ai/local-skills-node'
import { challenge } from '@tamery/shared/auth/challenge'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { BadRequest, NotFound } from '@tamery/shared/errors/http'
import {
  NotAttested,
  OtherAccount,
  PairingDeclined,
  UnknownHostKey,
} from '@tamery/shared/errors/machine'
import { MACHINE_PROTOCOL, machineKey } from '@tamery/shared/machine'
import { MACHINE_LINK_HOST, machineLink } from '@tamery/shared/machine-link'
import { SafeURL } from '@tamery/shared/net/safe-url'
import { httpRequestHeaders } from '@tamery/shared/rpc/server'
import { Context, Effect, Option, Result } from 'effect'

import { Analytics } from '../analytics'
import { Api } from '../api'
import { env } from '../env'
import { installer } from '../installer'
import { paint } from '../paint'
import { Updates } from '../update-check'
import { confinement } from './confinement'
import { Connections } from './connections'
import { hostKeys } from './host-keys'
import { BrowserId } from './middleware'
import { pairings } from './pairings'
import { readsOnly } from './reads-only'
import { MachineRpcs } from './rpcs'
import { sharedConnections } from './shared-connections'

export interface Approver {
  ask: (request: { code: string; label: string }) => Effect.Effect<boolean>
  isFull: () => boolean
}

export class ThisMachine extends Context.Service<
  ThisMachine,
  {
    readonly approver: Approver
    readonly id: string
    readonly linkKey: Uint8Array
    readonly name: string
    /** WARN(security): Never built from the Host header's port, which a relay on another loopback port picks. */
    readonly origin: (host: string | null) => string
    readonly userId: string
  }
>()('cli/ThisMachine') {}

const UNNAMED_BROWSER = 'A browser'

const loadLocalDatabases = () =>
  import('@tamery/connection/local-databases/find')

const allowAll = () => Effect.succeed(true)

const refuseTeammate = () =>
  new BadRequest({
    message:
      'Its owner has to run this connection once on their computer before teammates can use it.',
  })

export const machineHandlers = MachineRpcs.toLayer(
  Effect.gen(function* makeMachineHandlers() {
    const analytics = yield* Analytics
    const api = yield* Api
    const connections = yield* Connections
    const machine = yield* ThisMachine
    const updates = yield* Updates

    const getInfo = Effect.gen(function* getInfo() {
      return {
        id: machine.id,
        installer,
        latestVersion: yield* updates.latest,
        name: machine.name,
        protocol: MACHINE_PROTOCOL,
        version: env.VERSION,
      }
    })

    // WARN(security): Asked of Tamery on every call, so leaving the workspace, a role change or unsharing stops a teammate at once.
    const askTeammateAccess = (teammateId: string, connectionId: string) =>
      api.rpc
        .GetTeammateAccess({
          connectionId,
          machineId: machine.id,
          userId: teammateId,
        })
        .pipe(Effect.orElseSucceed(() => null))

    const getTeammateAccess = Effect.fn(function* getTeammateAccess(
      teammateId: string,
      input: ConnectionInput
    ) {
      const access =
        'connectionId' in input &&
        sharedConnections.list().includes(input.connectionId)
          ? yield* askTeammateAccess(teammateId, input.connectionId)
          : null
      if (!access) {
        return yield* new NotFound({
          message: 'This connection does not run on this computer for you.',
        })
      }
      return access
    })

    const resolveForTeammate = (input: ConnectionInput, dialect: Dialect) =>
      connections.resolve(input, dialect).pipe(
        Effect.catchTags({
          NeedsSecrets: refuseTeammate,
          Unconfirmed: refuseTeammate,
        })
      )

    return MachineRpcs.of({
      ...queryHandlers({
        connection: Effect.fn(function* resolveConnection(input, dialect) {
          const browserId = yield* BrowserId
          const teammate = pairings.find(browserId)?.teammate ?? null
          const access = teammate
            ? yield* getTeammateAccess(teammate.id, input)
            : 'write'
          const resolved = yield* teammate
            ? resolveForTeammate(input, dialect)
            : connections.resolve(input, dialect)
          const refusal = confinement.getRefusal(resolved)
          if (refusal) {
            return yield* new BadRequest({ message: refusal })
          }
          // WARN(race): Opened here, before the driver, so an unknown host key reaches the browser as its own error.
          const opened = yield* Effect.result(forwarding.of(resolved))
          if (Result.isFailure(opened)) {
            const hostKey = hostKeys.getRefused(resolved, opened.failure)
            if (hostKey && teammate) {
              return yield* refuseTeammate()
            }
            return yield* hostKey
              ? Effect.fail(new UnknownHostKey({ hostKey }))
              : Effect.fail(
                  toDriverFailed(toDriverError(dialect, opened.failure))
                )
          }
          return {
            connectionString: resolved,
            guardWrite:
              access === 'read'
                ? (query: string) =>
                    readsOnly(dialect, query)
                      ? Effect.void
                      : Effect.fail(
                          new BadRequest({
                            message:
                              'Your workspace role lets you only read through this computer: one read-only statement at a time.',
                          })
                        )
                : null,
            ownerId: browserId,
          }
        }),
        owner: Effect.service(BrowserId),
      }),
      FindLocalDatabases: () =>
        Effect.gen(function* findLocalDatabases() {
          const { localDatabases } = yield* Effect.promise(loadLocalDatabases)
          const found = yield* localDatabases.find
          return found.map((database) => ({
            ...database,
            hasPassword:
              database.hasPassword &&
              confinement.allowsFoundPassword(database.connectionString),
          }))
        }),
      GreetMachine: (input) =>
        Effect.gen(function* greetMachine() {
          const hash = input.browserId && pairings.find(input.browserId)?.hash
          return {
            ...(yield* getInfo),
            proof: hash ? machineKey.proof(hash, input.nonce) : null,
          }
        }),
      // WARN(security): Never return the password: a found one is another app's secret the browser never had.
      KeepFoundPassword: (input) =>
        Effect.gen(function* keepFoundPassword() {
          const { localDatabases } = yield* Effect.promise(loadLocalDatabases)
          const { password } = yield* localDatabases.unlock(input.found)
          if (
            !password ||
            !confinement.allowsFoundPassword(input.found) ||
            !connectionSecrets.isSameServer(input.found, input.connectionString)
          ) {
            return false
          }
          const kept = new SafeURL(input.connectionString)
          kept.password = encodeURIComponent(password)
          return yield* connections.save(
            {
              connectionId: input.connectionId,
              connectionString: kept.toString(),
            },
            allowAll
          )
        }),
      ListLocalSkills: () => Effect.promise(() => localSkills.list()),
      PairBrowser: (input) =>
        Effect.gen(function* pairBrowser() {
          const headers = yield* httpRequestHeaders
          const isLinked = headers.get('host') === MACHINE_LINK_HOST
          if (input.userId !== machine.userId && !isLinked) {
            return yield* new OtherAccount()
          }
          // WARN(race): Before any call to Tamery, so a flood of requests costs the API nothing once the terminal has enough to answer.
          if (input.userId === machine.userId && machine.approver.isFull()) {
            return yield* new PairingDeclined()
          }
          const origin = machine.origin(headers.get('host'))
          const attested = yield* Effect.result(
            api.rpc.IdentifyMachineAttestation({
              nonce: input.browserNonce,
              origin,
            })
          )
          if (Result.isFailure(attested)) {
            return yield* new NotAttested()
          }
          const user = attested.success
          if (!user || (user.id !== machine.userId && !isLinked)) {
            return yield* new OtherAccount()
          }
          const teammate =
            user.id === machine.userId
              ? null
              : { id: user.id, label: `${user.name} (${user.email})` }
          // WARN(security): Tamery may vouch a teammate in, but only for a connection the owner shared on this machine.
          if (
            teammate &&
            (pairings.isRemoved(teammate.id) ||
              Option.isNone(
                yield* Effect.findFirst(
                  sharedConnections.list(),
                  (connectionId: string) =>
                    Effect.map(
                      askTeammateAccess(teammate.id, connectionId),
                      (access) => access !== null
                    )
                )
              ))
          ) {
            return yield* new NotFound({
              message: 'Nothing on this computer is shared with you.',
            })
          }
          const attestedHere = yield* Effect.result(
            api.rpc.AttestMachine({ nonce: input.nonce, origin })
          )
          if (Result.isFailure(attestedHere)) {
            return yield* new NotAttested()
          }
          const label = input.label || UNNAMED_BROWSER
          if (teammate) {
            yield* analytics.capture('machine_teammate_paired', {})
            log.success(`Let in your teammate ${paint.bold(teammate.label)}.`)
            return { ...pairings.add(label, teammate), info: yield* getInfo }
          }
          const allowed = yield* machine.approver.ask({
            code: isLinked
              ? machineLink.code(input.browserNonce, machine.linkKey)
              : challenge.getUserCode(input.browserNonce),
            label,
          })
          yield* analytics.capture('machine_pair_answered', { allowed })
          if (!allowed) {
            log.info(`Did not allow ${paint.bold(label)}.`)
            return yield* new PairingDeclined()
          }
          log.success(`Allowed ${paint.bold(label)}.`)
          return { ...pairings.add(label, null), info: yield* getInfo }
        }),
      SaveSecrets: (input) =>
        connections.save(input, allowAll).pipe(Effect.asVoid),
      ShareConnection: ({ connectionId, shared }) =>
        Effect.gen(function* shareConnection() {
          sharedConnections.set(connectionId, shared)
          yield* analytics.capture('machine_connection_shared', { shared })
        }),
      TrustHostKey: (input) => Effect.sync(() => hostKeys.trust(input)),
      UnpairBrowser: () =>
        Effect.andThen(BrowserId, (browserId) =>
          Effect.sync(() => pairings.remove(browserId))
        ),
    })
  })
)
