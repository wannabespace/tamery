import {
  connectionMachines as connectionMachinesTable,
  machines as machinesTable,
} from '@tamery/db/schema'
import { challenge } from '@tamery/shared/challenge'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { formatDeviceLabel } from '@tamery/shared/device-label'
import { Conflict, Forbidden, NotFound } from '@tamery/shared/errors/http'
import { ChallengeMismatch } from '@tamery/shared/errors/machines'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { keepAlive } from '@tamery/shared/rpc'
import { makeSignature } from 'better-auth/crypto'
import { Effect, Schema, Stream } from 'effect'

import { auth, sendNewSignInEmail } from '~/lib/auth'
import { locateIp } from '~/lib/geo-ip'
import { BackgroundWork } from '~/platform/background'
import { Publisher } from '~/platform/publisher'
import { CurrentSession, RequestInfo } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'
import { SyncChange } from '~/rpc/schemas'
import { createEvents, createUserScopedSync } from '~/rpc/sync'

import { MachineAttestations } from './attestation'
import { ConnectionMachines } from './connection-machines'
import { Machines } from './machines'
import { ConnectionMachine, Machine, MachinesRpcs } from './rpcs'
import { SignInChallenges } from './sign-in-challenge'

const NEW_USER_WINDOW_MS = 10 * 60 * 1000

const signInEvents = Publisher.channel(
  'publisher:code-challenge',
  Schema.Struct({ ready: Schema.Boolean })
)
const machineEvents = Publisher.channel(
  'publisher:machines',
  SyncChange(Machine)
)
const connectionMachineEvents = Publisher.channel(
  'publisher:connection-machines',
  SyncChange(ConnectionMachine)
)

const toMachineId = (machineId: string) =>
  machineId === TAMERY_CLOUD ? TAMERY_CLOUD : machineIdSchema.parse(machineId)

const changeType = (row: { createdAt: Date; updatedAt: Date }) =>
  row.createdAt.getTime() === row.updatedAt.getTime()
    ? ('insert' as const)
    : ('update' as const)

export const machinesHandlers = MachinesRpcs.toLayer(
  Effect.gen(function* makeMachinesHandlers() {
    const attestations = yield* MachineAttestations
    const background = yield* BackgroundWork
    const challenges = yield* SignInChallenges
    const connectionMachines = yield* ConnectionMachines
    const machines = yield* Machines
    const signIns = yield* signInEvents
    const machineChanges = yield* machineEvents
    const connectionMachineChanges = yield* connectionMachineEvents

    return MachinesRpcs.of({
      GetSignInDevice: ({ codeChallenge }) =>
        challenges.getDevice(codeChallenge).pipe(
          Effect.map(
            (found) =>
              found && {
                label: found.userAgent
                  ? formatDeviceLabel(found.userAgent)
                  : null,
                location: found.ipAddress ? locateIp(found.ipAddress) : null,
              }
          )
        ),
      ExchangeSignInChallenge: ({ codeChallenge, verifier }) =>
        Effect.gen(function* exchange() {
          if (challenge.generateCode(verifier) !== codeChallenge) {
            return yield* new ChallengeMismatch()
          }
          const { headers } = yield* RequestInfo
          // WARN(race): Uninterruptible from the claim on: a claimed sign-in that never gets its session is lost.
          return yield* Effect.gen(function* claim() {
            const signIn = yield* challenges.claimSignIn(codeChallenge)
            if (!signIn) {
              return yield* new Forbidden({
                message:
                  "We couldn't authenticate you. Please try signing in again.",
              })
            }
            const context = yield* Effect.promise(() => auth.$context)
            // WARN(engine): Outside a better-auth endpoint createSession sees no request headers, and the new-sign-in email reads these.
            const session = yield* Effect.promise(() =>
              context.internalAdapter.createSession(signIn.userId, false, {
                ipAddress: headers.get(CLIENT_IP_HEADER),
                userAgent: headers.get('User-Agent'),
              })
            )
            yield* background.fork(
              Effect.promise(() =>
                sendNewSignInEmail({ ...session, newUser: signIn.newUser })
              )
            )
            yield* challenges.removeDevice(codeChallenge)
            const signature = yield* Effect.promise(() =>
              makeSignature(session.token, context.secret)
            )
            return {
              newUser: signIn.newUser,
              token: `${session.token}.${signature}`,
            }
          }).pipe(Effect.uninterruptible)
        }),
      ListenSignInChallenge: ({ codeChallenge }) =>
        Stream.unwrap(
          Effect.gen(function* listen() {
            const { headers } = yield* RequestInfo
            const events = signIns.subscribe(codeChallenge)
            yield* challenges.registerDevice(codeChallenge, {
              ipAddress: headers.get(CLIENT_IP_HEADER),
              userAgent: headers.get('User-Agent'),
            })
            const signIn = yield* challenges.getSignIn(codeChallenge)
            return keepAlive(
              Stream.concat(Stream.make({ ready: !!signIn }), events)
            )
          })
        ),
      PublishSignInChallenge: ({ codeChallenge }) =>
        Effect.gen(function* publish() {
          const { user } = yield* CurrentSession
          // WARN(security): Only a device waiting on its own `listen` may get a session, never a challenge someone only linked to.
          if (!(yield* challenges.getDevice(codeChallenge))) {
            return yield* new NotFound({
              message:
                'This sign-in request expired or was never started. Start signing in again on your device.',
            })
          }
          yield* challenges.setSignIn(codeChallenge, {
            newUser: Date.now() - user.createdAt.getTime() < NEW_USER_WINDOW_MS,
            userId: user.id,
          })
          yield* signIns.publish(codeChallenge, { ready: true })
        }),
      AttestMachine: ({ nonce, origin }) =>
        Effect.gen(function* attest() {
          const { user } = yield* CurrentSession
          yield* rateLimit({
            key: `machine-attest:${user.id}`,
            limit: 30,
            window: '1 minute',
          })
          yield* attestations.set(nonce, origin, user.id)
        }),
      VerifyMachineAttestation: ({ nonce, origin }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          attestations
            .take(nonce, origin)
            .pipe(Effect.map((userId) => userId === user.id))
        ),
      CreateConnectionMachine: (input) =>
        Effect.gen(function* create() {
          const { user } = yield* CurrentSession
          const row = yield* connectionMachines.create(user.id, {
            ...input,
            machineId: toMachineId(input.machineId),
          })
          if (!row) {
            return yield* new NotFound({
              message: 'Connection or machine not found',
            })
          }
          yield* connectionMachineChanges.publish(user.id, {
            type: changeType(row),
            value: row,
          })
          return row
        }),
      ConnectionMachineEvents: createEvents(connectionMachineEvents),
      RemoveConnectionMachine: ({ id }) =>
        Effect.gen(function* remove() {
          const { user } = yield* CurrentSession
          yield* connectionMachines.remove(user.id, id)
          yield* connectionMachineChanges.publish(user.id, {
            key: id,
            type: 'delete',
          })
        }),
      SyncConnectionMachines: createUserScopedSync(
        connectionMachinesTable,
        ConnectionMachine
      ),
      UpdateConnectionMachine: ({ id, machineId }) =>
        Effect.gen(function* update() {
          const { user } = yield* CurrentSession
          const updated = yield* connectionMachines.update(user.id, {
            id,
            machineId: toMachineId(machineId),
          })
          if (!updated) {
            return yield* new NotFound({ message: 'Machine not found' })
          }
          yield* connectionMachineChanges.publish(user.id, {
            type: 'update',
            value: updated,
          })
          return updated
        }),
      MachineEvents: createEvents(machineEvents),
      RegisterMachine: (input) =>
        Effect.gen(function* register() {
          const { user } = yield* CurrentSession
          const row = yield* machines.register(user.id, input)
          if (!row) {
            return yield* new Conflict({
              message: 'This machine is registered to another account.',
            })
          }
          yield* machineChanges.publish(user.id, {
            type: changeType(row),
            value: row,
          })
        }),
      RemoveMachine: ({ id }) =>
        Effect.gen(function* remove() {
          const { user } = yield* CurrentSession
          yield* machines.remove(user.id, id)
          yield* machineChanges.publish(user.id, { key: id, type: 'delete' })
        }),
      SyncMachines: createUserScopedSync(machinesTable, Machine),
    })
  })
)
