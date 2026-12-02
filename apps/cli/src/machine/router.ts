import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { log } from '@clack/prompts'
import { os } from '@orpc/server'
import type { RouterClient } from '@orpc/server'
import { toDriverError } from '@tamery/connection/errors/to-driver-error'
import { forwarding } from '@tamery/connection/forwarding'
import type { QueryServices } from '@tamery/connection/queries/executors'
import { connectionSecrets } from '@tamery/connection/secrets'
import { createQueryRouter, toQueryError } from '@tamery/query-proxy'
import { challenge } from '@tamery/shared/challenge'
import { localSkills } from '@tamery/shared/local-skills'
import {
  MACHINE_PROTOCOL,
  machineHostKey,
  machineKey,
} from '@tamery/shared/machine'
import { SafeURL } from '@tamery/shared/safe-url'
import type { Context } from 'effect'
import { Effect, Result, Schema, SchemaTransformation } from 'effect'

import { Analytics } from '../analytics'
import { Api } from '../api'
import { env } from '../env'
import { installer } from '../installer'
import { paint } from '../paint'
import { Updates } from '../update-check'
import { confinement } from './confinement'
import { Connections } from './connections'
import type { answerVaultFailures } from './errors'
import { queryErrors } from './errors'
import { hostKeys } from './host-keys'
import { pairings } from './pairings'
import { printable } from './printable'

export type MachineServices =
  | Analytics
  | Api
  | Connections
  | QueryServices
  | Updates

const base = os.$context<{
  authorization: string | null
  'effect/context': Context.Context<MachineServices>
  'effect/wrap': typeof answerVaultFailures
  origin: string
}>()

const UNNAMED_BROWSER = 'A browser'
const HEX_64 = /^[\dA-Fa-f]{64}$/u
const MAX_LABEL_LENGTH = 100

const nonce = Schema.String.check(Schema.isPattern(HEX_64))
const connectionId = Schema.String.check(Schema.isUUID(7))
const connectionString = Schema.String.check(Schema.isMinLength(1))

export interface Approver {
  ask: (request: { code: string; label: string }) => Effect.Effect<boolean>
  isFull: () => boolean
}

const loadLocalDatabases = () =>
  import('@tamery/connection/local-databases/find')

const allowAll = () => Effect.succeed(true)

const authed = base
  .errors({
    UNAUTHORIZED: { message: 'This browser is not paired with the machine.' },
  })
  .use(({ context, errors, next }) => {
    const browserId = pairings.authenticate(context.authorization)
    if (!browserId) {
      throw errors.UNAUTHORIZED()
    }
    return next({ context: { browserId } })
  })

export const createRouter = ({
  approver,
  id,
  name,
  userId,
}: {
  approver: Approver
  id: string
  name: string
  userId: string
}) => {
  const getInfo = Effect.gen(function* getInfo() {
    const updates = yield* Updates
    return {
      id,
      installer,
      latestVersion: yield* updates.latest,
      name,
      protocol: MACHINE_PROTOCOL,
      version: env.VERSION,
    }
  })

  return {
    machine: {
      hello: base
        .input(
          Schema.Struct({ browserId: Schema.NullOr(Schema.String), nonce })
        )
        .effect(function* hello({ input }) {
          const hash = input.browserId && pairings.find(input.browserId)?.hash
          return {
            ...(yield* getInfo),
            proof: hash ? machineKey.proof(hash, input.nonce) : null,
          }
        }),
      /** WARN(security): Anything reaching the port can send `userId` and `label`; only Tamery's check of `browserNonce` proves the request is the user's. */
      pair: base
        .errors({
          DECLINED: {
            message:
              'The machine did not allow this browser: it was declined, or nobody answered within 2 minutes. Click Connect again and allow it on that computer.',
          },
          NOT_ATTESTED: {
            message:
              'The machine could not confirm its account with Tamery. Check that it is online and signed in, then pair again.',
          },
          OTHER_ACCOUNT: {
            message:
              'This machine is signed in to another Tamery account. Sign in to that one here, or run `tamery logout` and `tamery machine` on that computer.',
          },
        })
        .input(
          Schema.Struct({
            browserNonce: nonce,
            label: Schema.String.check(
              Schema.isMaxLength(MAX_LABEL_LENGTH)
            ).pipe(
              Schema.decodeTo(
                Schema.String,
                SchemaTransformation.transform({
                  decode: printable,
                  encode: (label) => label,
                })
              )
            ),
            nonce,
            userId: Schema.String,
          })
        )
        .effect(function* pair({ context, errors, input }) {
          if (input.userId !== userId) {
            return yield* Effect.fail(errors.OTHER_ACCOUNT())
          }
          // WARN(race): Before any call to Tamery, so a flood of requests costs the API nothing once the terminal has enough to answer.
          if (approver.isFull()) {
            return yield* Effect.fail(errors.DECLINED())
          }
          const api = yield* Api
          const isUsersBrowser = yield* Effect.result(
            api.rpc.account.machine
              .verify({ nonce: input.browserNonce, origin: context.origin })
              .pipe(
                Effect.tap((verified) =>
                  verified
                    ? api.rpc.account.machine.attest({
                        nonce: input.nonce,
                        origin: context.origin,
                      })
                    : Effect.void
                )
              )
          )
          if (Result.isFailure(isUsersBrowser)) {
            return yield* Effect.fail(
              errors.NOT_ATTESTED({ cause: isUsersBrowser.failure })
            )
          }
          if (!isUsersBrowser.success) {
            return yield* Effect.fail(errors.OTHER_ACCOUNT())
          }
          const label = input.label || UNNAMED_BROWSER
          const allowed = yield* approver.ask({
            code: challenge.getUserCode(input.browserNonce),
            label,
          })
          const analytics = yield* Analytics
          yield* analytics.capture('machine_pair_answered', {
            allowed,
          })
          if (!allowed) {
            log.info(`Did not allow ${paint.bold(label)}.`)
            return yield* Effect.fail(errors.DECLINED())
          }
          log.success(`Allowed ${paint.bold(label)}.`)
          return { ...pairings.add(label), info: yield* getInfo }
        }),
      saveSecrets: authed
        .errors({ NOT_FOUND: queryErrors.NOT_FOUND })
        .input(Schema.Struct({ connectionId, connectionString }))
        .effect(function* saveSecrets({ errors, input }) {
          const connections = yield* Connections
          yield* connections.save(input, allowAll, errors)
        }),
      trustHostKey: authed
        .input(machineHostKey)
        .handler(({ input }) => hostKeys.trust(input)),
      unpair: authed.handler(({ context }) =>
        pairings.remove(context.browserId)
      ),
    },
    localDatabases: {
      find: authed.effect(function* find() {
        const { localDatabases } = yield* Effect.promise(loadLocalDatabases)
        const found = yield* localDatabases.find
        return found.map((database) => ({
          ...database,
          hasPassword:
            database.hasPassword &&
            confinement.allowsFoundPassword(database.connectionString),
        }))
      }),
      // WARN(security): Never return the password: a found one is another app's secret the browser never had.
      keepPassword: authed
        .errors({ NOT_FOUND: queryErrors.NOT_FOUND })
        .input(
          Schema.Struct({
            connectionId,
            connectionString,
            found: connectionString,
          })
        )
        .effect(function* keepPassword({ errors, input }) {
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
          const connections = yield* Connections
          return yield* connections.save(
            {
              connectionId: input.connectionId,
              connectionString: kept.toString(),
            },
            allowAll,
            errors
          )
        }),
    },
    localSkills: {
      list: authed.handler(() => localSkills.list()),
    },
    query: createQueryRouter(authed.errors(queryErrors), {
      connection: (input, context, dialect, errors) =>
        Effect.gen(function* resolveConnection() {
          const connections = yield* Connections
          const resolved = yield* connections.resolve(input, dialect, errors)
          const refusal = confinement.getRefusal(resolved)
          if (refusal) {
            return yield* Effect.fail(errors.BAD_REQUEST({ message: refusal }))
          }
          // WARN(race): Opened here, before the driver, so an unknown host key reaches the browser as its own error.
          const opened = yield* Effect.result(forwarding.of(resolved))
          if (Result.isFailure(opened)) {
            const hostKey = hostKeys.getRefused(resolved, opened.failure)
            return yield* hostKey
              ? Effect.fail(errors.UNKNOWN_HOST_KEY({ data: hostKey }))
              : Effect.fail(
                  toQueryError(toDriverError(dialect, opened.failure))
                )
          }
          return { connectionString: resolved, ownerId: context.browserId }
        }),
      owner: (context) => Effect.succeed(context.browserId),
    }),
  }
}

export type MachineRouter = RouterClient<ReturnType<typeof createRouter>>
