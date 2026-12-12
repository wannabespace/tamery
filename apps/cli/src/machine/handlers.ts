import { log } from '@clack/prompts'
import { toDriverError } from '@tamery/connection/errors/to-driver-error'
import { forwarding } from '@tamery/connection/forwarding'
import { connectionSecrets } from '@tamery/connection/secrets'
import { queryHandlers, toDriverFailed } from '@tamery/query-proxy'
import type { ConnectionInput } from '@tamery/query-proxy'
import { localSkills } from '@tamery/shared/ai/local-skills-node'
import type {
  RemoteAgentItem,
  RemoteAgentPrompt,
} from '@tamery/shared/ai/remote-agent'
import { challenge } from '@tamery/shared/auth/challenge'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { BadRequest, NotFound } from '@tamery/shared/errors/http'
import {
  AgentsNotAllowed,
  AgentsOff,
  NotAttested,
  OtherAccount,
  PairingDeclined,
  UnknownHostKey,
} from '@tamery/shared/errors/machine'
import { MACHINE_PROTOCOL, machineKey } from '@tamery/shared/machine'
import { machineLink } from '@tamery/shared/machine-link'
import { SafeURL } from '@tamery/shared/net/safe-url'
import { Clock, Context, Effect, Option, Result, Stream } from 'effect'

import { Analytics } from '../analytics'
import { Api } from '../api'
import { env } from '../env'
import { installer } from '../installer'
import { paint } from '../paint'
import { Updates } from '../update-check'
import { confinement } from './confinement'
import { Connections } from './connections'
import { hostKeys } from './host-keys'
import { Browser, LinkSession } from './middleware'
import { pairings } from './pairings'
import { printable, toLabel } from './printable'
import { readsOnly } from './reads-only'
import { MachineRpcs } from './rpcs'
import { sharedConnections } from './shared-connections'
import { sayInTerminal } from './terminal-question'

export interface Approver {
  /** WARN(security): `agents` only from a separate yes at this computer, never implied by `allowed`. */
  ask: (request: {
    code: string
    label: string
    linked: boolean
  }) => Effect.Effect<{ agents: boolean; allowed: boolean }>
  isFull: () => boolean
}

export interface MachineAgents {
  /** WARN(security): Asked at this computer, apart from any pairing. */
  allow: (from: string) => Effect.Effect<boolean>
  list: Effect.Effect<readonly string[] | null>
  run: (
    prompt: RemoteAgentPrompt,
    from: string
  ) => Stream.Stream<RemoteAgentItem, AgentsOff>
}

export class ThisMachine extends Context.Service<
  ThisMachine,
  {
    /** WARN(contract): Only the desktop app runs agents; the CLI has none. */
    readonly agents: MachineAgents | null
    readonly approver: Approver
    readonly id: string
    /** WARN(security): Set only for requests the link carries, never from anything in the request. */
    readonly linkKey: string | null
    readonly name: string
    /** WARN(security): Never built from the Host header's port, which a relay on another loopback port picks. */
    readonly origin: () => string
    readonly userId: string
  }
>()('cli/ThisMachine') {}

const UNNAMED_BROWSER = 'A browser'
const OFFER_MS = 2 * 60 * 1000
const MAX_OFFERS = 16

const loadLocalDatabases = () =>
  import('@tamery/connection/local-databases/find')

const allowAll = () => Effect.succeed(true)

const refuseTeammate = () =>
  new BadRequest({
    message:
      'Its owner has to run this connection on their computer, as it is saved now, before teammates can use it.',
  })

export const machineHandlers = MachineRpcs.toLayer(
  Effect.gen(function* makeMachineHandlers() {
    const analytics = yield* Analytics
    const api = yield* Api
    const connections = yield* Connections
    const machine = yield* ThisMachine
    const updates = yield* Updates
    const offers = new Map<
      string,
      { expires: number; machineNonce: string; session: string }
    >()

    // WARN(security): Agents answer only over the link, sealed end to end; at its address the machine runs none.
    const linkedAgents = machine.linkKey === null ? null : machine.agents

    /** WARN(security): The one gate to agents: a paired browser this computer let use them, apart from its queries. */
    const reachAgents = Effect.gen(function* reachAgents() {
      const browser = yield* Browser
      const pairing = pairings.find(browser.id)
      if (linkedAgents && !pairing?.agents) {
        return yield* new AgentsNotAllowed()
      }
      return {
        agents: linkedAgents,
        from: pairing?.label ?? UNNAMED_BROWSER,
      }
    })

    // WARN(security): Over the link the transcript comes only from an offer made in this same session, so a relay's own session cannot take the browser's.
    const takeTranscript = Effect.fn(function* takeTranscript({
      codeNonce,
    }: {
      codeNonce?: string | undefined
    }) {
      if (!machine.linkKey) {
        return null
      }
      const now = yield* Clock.currentTimeMillis
      const session = yield* Effect.serviceOption(LinkSession)
      const commitment = codeNonce ? machineLink.commitment(codeNonce) : ''
      const offer = offers.get(commitment)
      offers.delete(commitment)
      if (
        !codeNonce ||
        !offer ||
        offer.expires <= now ||
        Option.getOrNull(session) !== offer.session
      ) {
        return yield* new PairingDeclined()
      }
      return {
        browserNonce: codeNonce,
        machineId: machine.id,
        machineKey: machine.linkKey,
        machineNonce: offer.machineNonce,
      }
    })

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

    const askTeammateAccess = (
      teammateId: string,
      connectionIds: readonly string[]
    ) =>
      api.rpc
        .GetTeammateAccess({
          connectionIds: [...connectionIds],
          machineId: machine.id,
          userId: teammateId,
        })
        .pipe(Effect.orElseSucceed(() => []))

    // WARN(security): Asked of Tamery on every call and every later step of a transaction, so leaving the workspace, a role change or unsharing stops a teammate at once.
    const getTeammateGuard = Effect.fn(function* getTeammateGuard(
      teammateId: string,
      input: ConnectionInput,
      dialect: Dialect
    ) {
      const saved = 'connectionId' in input ? input : null
      const [granted] =
        saved && sharedConnections.list().includes(saved.connectionId)
          ? yield* askTeammateAccess(teammateId, [saved.connectionId])
          : []
      if (
        !granted ||
        (saved?.resourceName && !granted.resources.includes(saved.resourceName))
      ) {
        return yield* new NotFound({
          message: 'This connection does not run on this computer for you.',
        })
      }
      if (granted.access === 'write') {
        return null
      }
      // WARN(engine): SQL Server opens no read-only transaction, so only the statement check would stand between a viewer and a write.
      if (dialect === Dialect.MSSQL) {
        return yield* new BadRequest({
          message:
            'SQL Server cannot open a read-only transaction, so your workspace role cannot run it through this computer.',
        })
      }
      return (query: string) =>
        readsOnly(dialect, query)
          ? Effect.void
          : Effect.fail(
              new BadRequest({
                message:
                  'Your workspace role lets you only read through this computer: one read-only statement at a time.',
              })
            )
    })

    const audit = Effect.fn(function* audit(
      input: { dialect: Dialect; query: string } & Partial<{
        connectionId: string
        txId: string
      }>
    ) {
      const { teammate } = yield* Browser
      if (!teammate) {
        return
      }
      const [verb = ''] = printable(input.query).trim().split(/\s/u, 1)
      yield* sayInTerminal(() =>
        log.info(
          `${paint.bold(teammate.label)} ran ${verb.slice(0, 32).toUpperCase()} on ${input.connectionId ?? `transaction ${input.txId}`} (${input.dialect}).`
        )
      )
    })

    const queries = queryHandlers({
      connection: Effect.fn(function* resolveConnection(input, dialect) {
        const browser = yield* Browser
        const { teammate } = browser
        const recheck =
          teammate && getTeammateGuard(teammate.id, input, dialect)
        const guardWrite = recheck ? yield* recheck : null
        const resolved = yield* teammate
          ? connections.resolve(input, dialect, true).pipe(
              Effect.catchTags({
                NeedsSecrets: refuseTeammate,
                Unconfirmed: refuseTeammate,
              })
            )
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
          guardWrite,
          ownerId: browser.id,
          recheck,
        }
      }),
      owner: Browser.pipe(
        Effect.map(({ id, teammate }) => ({ id, rechecked: teammate !== null }))
      ),
    })

    return MachineRpcs.of({
      ...queries,
      ExecuteQuery: (input) =>
        Effect.andThen(audit(input), queries.ExecuteQuery(input)),
      ExecuteTransactionQuery: (input) =>
        Effect.andThen(audit(input), queries.ExecuteTransactionQuery(input)),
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
      AllowMachineAgents: () =>
        Effect.gen(function* allowMachineAgents() {
          if (!linkedAgents) {
            return yield* new AgentsOff()
          }
          const { id: browserId } = yield* Browser
          const allowed = yield* linkedAgents.allow(
            pairings.find(browserId)?.label ?? UNNAMED_BROWSER
          )
          yield* analytics.capture('machine_agents_answered', { allowed })
          if (allowed) {
            pairings.setAgents(browserId, true)
          }
          return allowed
        }),
      ForgetMachineAgents: () =>
        Effect.andThen(Browser, ({ id }) =>
          Effect.sync(() => pairings.setAgents(id, false))
        ),
      ListMachineAgents: () =>
        Effect.andThen(
          reachAgents,
          ({ agents }) => agents?.list ?? Effect.succeed(null)
        ),
      OfferPairing: (input) =>
        Effect.gen(function* offerPairing() {
          const now = yield* Clock.currentTimeMillis
          for (const [commitment, { expires }] of offers) {
            if (expires <= now) {
              offers.delete(commitment)
            }
          }
          const session = yield* Effect.serviceOption(LinkSession)
          if (
            Option.isNone(session) ||
            offers.has(input.commitment) ||
            offers.size >= MAX_OFFERS ||
            machine.approver.isFull()
          ) {
            return yield* new PairingDeclined()
          }
          const machineNonce = machineKey.nonce()
          offers.set(input.commitment, {
            expires: now + OFFER_MS,
            machineNonce,
            session: session.value,
          })
          return { machineNonce }
        }),
      PairBrowser: (input) =>
        Effect.gen(function* pairBrowser() {
          const isLinked = machine.linkKey !== null
          if (input.userId !== machine.userId && !isLinked) {
            return yield* new OtherAccount()
          }
          // WARN(race): Before any call to Tamery, so a flood of requests costs the API nothing once the terminal has enough to answer.
          if (input.userId === machine.userId && machine.approver.isFull()) {
            return yield* new PairingDeclined()
          }
          const transcript = yield* takeTranscript(input)
          const bind = (nonce: string) =>
            transcript ? machineLink.attestedNonce(transcript, nonce) : nonce
          const origin = machine.origin()
          const attested = yield* Effect.result(
            api.rpc.IdentifyMachineAttestation({
              nonce: bind(input.browserNonce),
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
              : { id: user.id, label: toLabel(`${user.name} (${user.email})`) }
          // WARN(security): Tamery may vouch a teammate in, but only for a connection the owner shared on this machine.
          if (
            teammate &&
            (pairings.isRemoved(teammate.id) ||
              (yield* askTeammateAccess(teammate.id, sharedConnections.list()))
                .length === 0)
          ) {
            return yield* new NotFound({
              message: 'Nothing on this computer is shared with you.',
            })
          }
          const attestedHere = yield* Effect.result(
            api.rpc.AttestMachine({ nonce: bind(input.nonce), origin })
          )
          if (Result.isFailure(attestedHere)) {
            return yield* new NotAttested()
          }
          if (teammate) {
            // WARN(race): Checked again after the calls to Tamery, so a removal made meanwhile is never undone by this pairing.
            const added = pairings.addTeammate(teammate)
            if (!added) {
              return yield* new NotFound({
                message: 'Nothing on this computer is shared with you.',
              })
            }
            yield* analytics.capture('machine_teammate_paired', {})
            yield* sayInTerminal(() =>
              log.success(`Let in your teammate ${paint.bold(teammate.label)}.`)
            )
            return { ...added, info: yield* getInfo }
          }
          const label = input.label || UNNAMED_BROWSER
          const code = transcript
            ? machineLink.pairingCode(transcript)
            : challenge.getUserCode(input.browserNonce)
          const { agents, allowed } = yield* machine.approver.ask({
            code,
            label,
            linked: transcript !== null,
          })
          yield* analytics.capture('machine_pair_answered', {
            agents,
            allowed,
          })
          if (!allowed) {
            yield* sayInTerminal(() =>
              log.info(`Did not allow ${paint.bold(label)}.`)
            )
            return yield* new PairingDeclined()
          }
          yield* sayInTerminal(() =>
            log.success(`Allowed ${paint.bold(label)}.`)
          )
          return {
            ...pairings.add(label, allowed && agents),
            info: yield* getInfo,
          }
        }),
      RunMachineAgent: (input) =>
        Stream.unwrap(
          reachAgents.pipe(
            Effect.map(({ agents, from }) =>
              agents ? agents.run(input, from) : Stream.fail(new AgentsOff())
            )
          )
        ),
      SaveSecrets: (input) =>
        connections.save(input, allowAll).pipe(Effect.asVoid),
      ShareConnection: ({ connectionId, shared }) =>
        Effect.gen(function* shareConnection() {
          sharedConnections.set(connectionId, shared)
          yield* analytics.capture('machine_connection_shared', { shared })
        }),
      TrustHostKey: (input) => Effect.sync(() => hostKeys.trust(input)),
      UnpairBrowser: () =>
        Effect.andThen(Browser, ({ id }) =>
          Effect.sync(() => pairings.remove(id))
        ),
    })
  })
)
