import { log } from '@clack/prompts'
import { toDriverError } from '@tamery/connection/errors/to-driver-error'
import { forwarding } from '@tamery/connection/forwarding'
import { connectionSecrets } from '@tamery/connection/secrets'
import { queryHandlers, toDriverFailed } from '@tamery/query-proxy'
import { localSkills } from '@tamery/shared/ai/local-skills-node'
import type {
  RemoteAgentItem,
  RemoteAgentPrompt,
} from '@tamery/shared/ai/remote-agent'
import { challenge } from '@tamery/shared/auth/challenge'
import { BadRequest } from '@tamery/shared/errors/http'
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
import { httpRequestHeaders } from '@tamery/shared/rpc/server'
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
import { BrowserId, LinkSession } from './middleware'
import { pairings } from './pairings'
import { MachineRpcs } from './rpcs'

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
    readonly origin: (host: string | null) => string
    readonly userId: string
  }
>()('cli/ThisMachine') {}

const UNNAMED_BROWSER = 'A browser'
const OFFER_MS = 2 * 60 * 1000
const MAX_OFFERS = 16

const loadLocalDatabases = () =>
  import('@tamery/connection/local-databases/find')

const allowAll = () => Effect.succeed(true)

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
      const pairing = pairings.find(yield* BrowserId)
      if (linkedAgents && !pairing?.agents) {
        return yield* new AgentsNotAllowed()
      }
      return {
        agents: linkedAgents,
        from: pairing?.label ?? UNNAMED_BROWSER,
      }
    })

    // WARN(security): Over the link the code comes only from an offer made in this same session, so a relay's own session cannot take the browser's.
    const getPairingCode = Effect.fn(function* getPairingCode({
      browserNonce,
      codeNonce,
    }: {
      browserNonce: string
      codeNonce?: string | undefined
    }) {
      if (!machine.linkKey) {
        return challenge.getUserCode(browserNonce)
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
      return machineLink.pairingCode({
        browserNonce: codeNonce,
        machineId: machine.id,
        machineKey: machine.linkKey,
        machineNonce: offer.machineNonce,
      })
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

    return MachineRpcs.of({
      ...queryHandlers({
        connection: Effect.fn(function* resolveConnection(input, dialect) {
          const resolved = yield* connections.resolve(input, dialect)
          const refusal = confinement.getRefusal(resolved)
          if (refusal) {
            return yield* new BadRequest({ message: refusal })
          }
          // WARN(race): Opened here, before the driver, so an unknown host key reaches the browser as its own error.
          const opened = yield* Effect.result(forwarding.of(resolved))
          if (Result.isFailure(opened)) {
            const hostKey = hostKeys.getRefused(resolved, opened.failure)
            return yield* hostKey
              ? Effect.fail(new UnknownHostKey({ hostKey }))
              : Effect.fail(
                  toDriverFailed(toDriverError(dialect, opened.failure))
                )
          }
          return { connectionString: resolved, ownerId: yield* BrowserId }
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
      AllowMachineAgents: () =>
        Effect.gen(function* allowMachineAgents() {
          if (!linkedAgents) {
            return yield* new AgentsOff()
          }
          const browserId = yield* BrowserId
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
        Effect.andThen(BrowserId, (browserId) =>
          Effect.sync(() => pairings.setAgents(browserId, false))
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
          if (input.userId !== machine.userId) {
            return yield* new OtherAccount()
          }
          // WARN(race): Before any call to Tamery, so a flood of requests costs the API nothing once the terminal has enough to answer.
          if (machine.approver.isFull()) {
            return yield* new PairingDeclined()
          }
          const headers = yield* httpRequestHeaders
          const origin = machine.origin(headers.get('host'))
          const isUsersBrowser = yield* Effect.result(
            api.rpc
              .VerifyMachineAttestation({ nonce: input.browserNonce, origin })
              .pipe(
                Effect.tap((verified) =>
                  verified
                    ? api.rpc.AttestMachine({
                        nonce: input.nonce,
                        origin,
                      })
                    : Effect.void
                )
              )
          )
          if (Result.isFailure(isUsersBrowser)) {
            return yield* new NotAttested()
          }
          if (!isUsersBrowser.success) {
            return yield* new OtherAccount()
          }
          const label = input.label || UNNAMED_BROWSER
          const code = yield* getPairingCode(input)
          const { agents, allowed } = yield* machine.approver.ask({
            code,
            label,
            linked: machine.linkKey !== null,
          })
          yield* analytics.capture('machine_pair_answered', {
            agents,
            allowed,
          })
          if (!allowed) {
            log.info(`Did not allow ${paint.bold(label)}.`)
            return yield* new PairingDeclined()
          }
          log.success(`Allowed ${paint.bold(label)}.`)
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
      TrustHostKey: (input) => Effect.sync(() => hostKeys.trust(input)),
      UnpairBrowser: () =>
        Effect.andThen(BrowserId, (browserId) =>
          Effect.sync(() => pairings.remove(browserId))
        ),
    })
  })
)
