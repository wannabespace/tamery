import { createHash, randomBytes } from 'node:crypto'
import { readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { configFiles } from '@tamery/cli/src/config-files'
import { teammatesIn } from '@tamery/cli/src/machine/pairings'
import { sharedConnectionsIn } from '@tamery/cli/src/machine/shared-connections'
import type { VaultAccount } from '@tamery/cli/src/vault'
import { PORTS } from '@tamery/shared/net/ports'
import { Uuid7 } from '@tamery/shared/schemas'
import {
  Context,
  Deferred,
  Effect,
  FiberHandle,
  FiberMap,
  Latch,
  Layer,
  Match,
  Option,
  Redacted,
  Result,
  Schema,
  Semaphore,
  Stream,
} from 'effect'
import type { MessageBoxOptions, UtilityProcess } from 'electron'
import {
  app,
  BrowserWindow,
  dialog,
  safeStorage,
  utilityProcess,
} from 'electron'

import { AgentHost } from '../agents/agent-host'
import { MachineRefused, storeWriteFailed } from '../errors'
import { createPrivateStore } from '../keys/private-store'
import type {
  MachineAccount,
  MachineProcessReply,
  MachineProcessRequest,
} from '../machine'
import { messages } from './messages'

const KEY_BYTES = 32

const store = createPrivateStore<{
  accountId?: string
  enabled: boolean
  publicUrl: string | null
  signedOutToken?: string
  /** WARN(contract): Kept across sign-out, as sign-in starts the machine unless the user turned it off. */
  turnedOff: boolean
  wrappedKey?: string
}>({
  defaults: { enabled: false, publicUrl: null, turnedOff: false },
  name: 'machine',
})

export type MachineState =
  | { status: 'off' | 'starting' }
  | { status: 'failed'; message: string }
  | { status: 'on'; registerError: string | null; url: string }

const isConnectionId = Schema.is(Uuid7)

/** WARN(contract): Its own folder, never the CLI's, so a `tamery logout` there never signs this app's machine out. */
const getConfigDir = () => path.join(app.getPath('userData'), 'machine')

const getTeammates = () => teammatesIn(getConfigDir())

const getVaultKey = Effect.gen(function* getVaultKey() {
  const wrapped = store.get('wrappedKey')
  if (wrapped) {
    const { result } = yield* Effect.tryPromise(() =>
      safeStorage.decryptStringAsync(Buffer.from(wrapped, 'base64'))
    )
    return Redacted.make(result)
  }
  const key = Redacted.make(randomBytes(KEY_BYTES).toString('base64'))
  const sealed = yield* Effect.tryPromise(() =>
    safeStorage.encryptStringAsync(Redacted.value(key))
  )
  yield* Effect.try({
    catch: storeWriteFailed,
    try: () => store.set('wrappedKey', sealed.toString('base64')),
  })
  return key
})

const DECLINED = { agents: false, allowed: false }

const askApproval = ({
  code,
  label,
  linked,
  offerAgents,
}: {
  code: string
  label: string
  linked: boolean
  offerAgents: boolean
}) =>
  Effect.suspend(() => {
    const parent =
      BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    // WARN(engine): macOS runs a box without a parent synchronously, blocking main and ignoring `signal`, so with no window decline and let the browser ask again.
    if (!parent) {
      return Effect.succeed(DECLINED)
    }
    const asksAgents = linked && offerAgents
    parent.show()
    app.focus({ steal: true })
    return Effect.promise((signal) =>
      dialog.showMessageBox(parent, {
        buttons: ['Don’t Allow', 'Allow'],
        cancelId: 0,
        defaultId: 0,
        detail: `Allow ${label}${linked ? ', reaching this computer through Tamery,' : ''} to run queries on this computer, with its files, SSH keys and credentials? Only if Tamery shows ${code}.`,
        message: 'Allow a browser to use this computer?',
        signal,
        type: 'question',
        // WARN(security): Agents are a separate yes, unticked: allowing queries never lets a browser start them.
        ...(asksAgents && {
          checkboxChecked: false,
          checkboxLabel: 'Also let it chat with agents on this computer',
        }),
      } satisfies MessageBoxOptions)
    ).pipe(
      Effect.map(({ checkboxChecked, response }) => ({
        agents: asksAgents && response === 1 && checkboxChecked,
        allowed: response === 1,
      }))
    )
  })

const send = (worker: UtilityProcess, request: MachineProcessRequest) =>
  worker.postMessage(request)

const readMachineId = () => {
  const saved = Result.try(() =>
    readFileSync(
      path.join(getConfigDir(), path.basename(configFiles.machineId)),
      'utf-8'
    )
  )
  return (Result.isSuccess(saved) && saved.success.trim()) || null
}

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('base64')

const assertSignedIn = Effect.fn(function* assertSignedIn(
  account: VaultAccount
) {
  if (hashToken(account.token) === store.get('signedOutToken')) {
    return yield* new MachineRefused({
      message: 'You signed out. Sign in again to use this computer.',
    })
  }
})

/** WARN(race): Its finalizer resolves once the process exited, so a restart never finds the port still taken. */
const forkWorker = Effect.acquireRelease(
  Effect.sync(() => {
    const worker = utilityProcess.fork(
      path.join(import.meta.dirname, './machine.js'),
      [],
      {
        env: {
          ...process.env,
          // WARN(engine): A utility process ignores `execArgv: ['--use-system-ca']`, and without the keychain its `fetch` refuses portless's dev CA.
          NODE_USE_SYSTEM_CA: '1',
          TAMERY_CONFIG_DIR: getConfigDir(),
        },
        serviceName: 'Tamery Machine',
      }
    )
    const exited = Latch.makeUnsafe()
    worker.on('error', (type, location) => {
      console.error('[Machine process]', type, location)
    })
    worker.once('exit', () => Latch.openUnsafe(exited))
    return { exited, worker }
  }),
  ({ exited, worker }) =>
    Effect.andThen(
      Effect.sync(() => worker.kill()),
      Latch.await(exited)
    )
)

const make = Effect.gen(function* makeMachineHost() {
  const agentHost = yield* AgentHost
  let state: MachineState = { status: 'off' }
  let id: string | null = null
  const running = yield* FiberHandle.make()
  /** WARN(race): `start` awaits the keychain before it holds the process, so a change running alongside would fork a second one. */
  const turn = yield* Semaphore.make(1)

  /** WARN(race): Synchronous, so the snapshots every window receives arrive in the order main changed them. */
  const getStatus = () => ({
    enabled: store.get('enabled'),
    id,
    publicUrl: store.get('publicUrl'),
    turnedOff: store.get('turnedOff'),
    ...state,
  })

  const publish = () => {
    const status = getStatus()
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send('machine.status', status)
    }
    return status
  }

  const setState = (next: MachineState) => {
    state = next
    publish()
  }

  const signIn = (account: VaultAccount) =>
    assertSignedIn(account).pipe(
      Effect.andThen(() =>
        store.get('accountId') === account.id
          ? Effect.succeed(false)
          : Effect.try({
              catch: storeWriteFailed,
              try: () => store.set({ accountId: account.id, publicUrl: null }),
            }).pipe(
              Effect.map(() => {
                publish()
                return true
              })
            )
      )
    )

  const serve = Effect.fn(function* serve(
    start: MachineProcessRequest,
    ready: Deferred.Deferred<undefined>
  ) {
    const { exited, worker } = yield* forkWorker
    const approvals = yield* FiberMap.make<string>()
    const agentTurns = yield* FiberMap.make<string>()
    const answered = messages<MachineProcessReply>(worker).pipe(
      Stream.takeUntil((reply) => reply.type === 'failed'),
      Stream.runForEach((reply) =>
        Match.value(reply).pipe(
          Match.discriminators('type')({
            approval: (approval) =>
              agentHost.list.pipe(
                Effect.andThen((agentIds) =>
                  askApproval({
                    ...approval,
                    offerAgents: !!agentIds && agentIds.length > 0,
                  })
                ),
                Effect.map((answer) =>
                  send(worker, { ...answer, id: approval.id, type: 'answer' })
                ),
                FiberMap.run(approvals, approval.id),
                Effect.asVoid
              ),
            'allow-agents': ({ from, id: askId }) =>
              agentHost.allowDevice(from).pipe(
                Effect.map((allowed) =>
                  send(worker, {
                    agents: allowed,
                    allowed,
                    id: askId,
                    type: 'answer',
                  })
                ),
                FiberMap.run(approvals, askId),
                Effect.asVoid
              ),
            'list-agents': ({ id: listingId }) =>
              agentHost.list.pipe(
                Effect.map((agentIds) =>
                  send(worker, { agentIds, id: listingId, type: 'agents' })
                )
              ),
            'run-agent': ({ from, id: turnId, prompt }) =>
              agentHost.run(prompt, from).pipe(
                Stream.runForEach((item) =>
                  Effect.sync(() =>
                    send(worker, { id: turnId, item, type: 'agent-item' })
                  )
                ),
                Effect.match({
                  onFailure: () =>
                    send(worker, { id: turnId, off: true, type: 'agent-end' }),
                  onSuccess: () =>
                    send(worker, { id: turnId, off: false, type: 'agent-end' }),
                }),
                FiberMap.run(agentTurns, turnId),
                Effect.asVoid
              ),
            'stop-agent': ({ id: turnId }) =>
              FiberMap.remove(agentTurns, turnId),
            failed: ({ message }) =>
              Effect.sync(() => setState({ message, status: 'failed' })),
            listening: ({ url }) =>
              Effect.andThen(
                Effect.sync(() => {
                  id = readMachineId()
                  setState({ registerError: null, status: 'on', url })
                }),
                Deferred.succeed(ready, undefined)
              ),
            registered: ({ registerError }) =>
              Effect.sync(() => {
                if (state.status === 'on') {
                  setState({ ...state, registerError })
                }
              }),
            settled: ({ id: approvalId }) =>
              FiberMap.remove(approvals, approvalId),
            started: ({ registerError, url }) =>
              Effect.sync(() => setState({ registerError, status: 'on', url })),
          }),
          Match.exhaustive
        )
      )
    )
    const stoppedUnexpectedly = Effect.andThen(
      Latch.await(exited),
      Effect.sync(() => {
        if (state.status !== 'failed') {
          setState({
            message:
              'This computer’s machine stopped unexpectedly. Turn it off and on again.',
            status: 'failed',
          })
        }
      })
    )
    send(worker, start)
    yield* Effect.raceFirst(answered, stoppedUnexpectedly)
  }, Effect.scoped)

  const start = Effect.fn(function* start(account: MachineAccount) {
    setState({ status: 'starting' })
    const key = yield* Effect.option(getVaultKey)
    if (Option.isNone(key) || !Redacted.value(key.value)) {
      setState({
        message:
          'The keychain refused this computer’s machine key. Unlock it, then restart Tamery.',
        status: 'failed',
      })
      return Option.none()
    }
    const ready = yield* Deferred.make<undefined>()
    yield* FiberHandle.run(
      running,
      serve(
        {
          account,
          key: Redacted.value(key.value),
          name: `${os.hostname().replace(/\.local$/u, '')} (desktop app)`,
          port: PORTS.DESKTOP_MACHINE,
          publicUrl: store.get('publicUrl'),
          type: 'start',
        },
        ready
      ).pipe(Effect.ensuring(Deferred.succeed(ready, undefined)))
    )
    return Option.some(ready)
  })

  const stop = Effect.andThen(
    FiberHandle.clear(running),
    Effect.sync(() => setState({ status: 'off' }))
  )

  const isRunning = () => Option.isSome(FiberHandle.getUnsafe(running))

  const restart = (account: MachineAccount) =>
    stop.pipe(
      Effect.andThen(Effect.sync(() => store.set('enabled', true))),
      Effect.andThen(start(account))
    )

  return {
    enable: (account: VaultAccount) =>
      turn.withPermit(
        Effect.gen(function* enable() {
          const isNewOwner = yield* signIn(account)
          if (!store.get('turnedOff') && (isNewOwner || !isRunning())) {
            yield* restart({ account, kind: 'switch' })
          }
          return getStatus()
        })
      ),
    /** WARN(security): On sign-out, before anything else, as the pairings, secrets, account and address it kept belong to the account leaving. */
    forget: (token: string | null) =>
      Effect.suspend(() => {
        if (token) {
          store.set('signedOutToken', hashToken(token))
        }
        return turn.withPermit(
          Effect.andThen(
            stop,
            Effect.sync(() => {
              store.set({ enabled: false, publicUrl: null })
              store.delete('accountId')
              store.delete('wrappedKey')
              rmSync(getConfigDir(), { force: true, recursive: true })
              id = null
              publish()
            })
          )
        )
      }),
    /** WARN(security): Only this app's own user, from main, removes or lets back a teammate here. */
    setTeammate: (change: { id: string; removed: boolean }) =>
      Effect.sync(() => {
        const here = getTeammates()
        const known = [...here.teammates(), ...here.removedTeammates()].find(
          (teammate) => teammate.id === change.id
        )
        if (!known) {
          return
        }
        if (change.removed) {
          here.removeTeammate(known)
        } else {
          here.allowTeammate(known.id)
        }
      }),
    /** WARN(security): Only this app's own user, from main, adds to what teammates may run here. */
    share: ({
      connectionId,
      shared,
    }: {
      connectionId: string
      shared: boolean
    }) =>
      isConnectionId(connectionId)
        ? Effect.sync(() =>
            sharedConnectionsIn(
              path.join(getConfigDir(), path.basename(configFiles.shared))
            ).set(connectionId, shared)
          )
        : Effect.fail(new Error('Not a connection id.')),
    teammates: () =>
      Effect.sync(() => {
        const here = getTeammates()
        const removed = here.removedTeammates()
        const removedIds = new Set(removed.map((teammate) => teammate.id))
        const paired = new Map(
          here
            .teammates()
            .filter((teammate) => !removedIds.has(teammate.id))
            .map((teammate) => [
              teammate.id,
              { id: teammate.id, label: teammate.label, removed: false },
            ])
        )
        return [
          ...paired.values(),
          ...removed.map((teammate) => ({ ...teammate, removed: true })),
        ]
      }),
    renew: (account: VaultAccount) =>
      turn.withPermit(
        Effect.gen(function* renew() {
          yield* assertSignedIn(account)
          if (store.get('enabled') && account.id === store.get('accountId')) {
            yield* restart({ account, kind: 'switch' })
          }
          return getStatus()
        })
      ),
    restore: turn.withPermit(
      Effect.suspend(() => {
        id = readMachineId()
        return store.get('enabled')
          ? Effect.asVoid(start({ kind: 'keep' }))
          : Effect.void
      })
    ),
    setPublicUrl: Effect.fn(function* setPublicUrl({
      account,
      publicUrl,
    }: {
      account: VaultAccount
      publicUrl: string | null
    }) {
      const parsed = publicUrl === null ? null : URL.parse(publicUrl)
      if (
        publicUrl !== null &&
        (parsed?.protocol !== 'https:' || parsed.username || parsed.password)
      ) {
        return yield* new MachineRefused({
          message:
            'The address must be an https:// URL, such as https://my-mac.tail1234.ts.net.',
        })
      }
      return yield* turn.withPermit(
        Effect.gen(function* changeAddress() {
          yield* assertSignedIn(account)
          if (account.id !== store.get('accountId')) {
            return yield* new MachineRefused({
              message:
                'Sign in as the account this computer’s machine runs for to change its address.',
            })
          }
          store.set('publicUrl', parsed?.origin ?? null)
          publish()
          if (isRunning()) {
            yield* restart({ kind: 'keep' })
          }
          return getStatus()
        })
      )
    }),
    status: getStatus,
    turnOff: turn.withPermit(
      Effect.suspend(() => {
        store.set({ enabled: false, turnedOff: true })
        return Effect.andThen(stop, Effect.sync(getStatus))
      })
    ),
    /** WARN(race): Resolves once the worker listens or failed, as a turn waiting on startup would hold sign-out and Turn off behind it. */
    turnOn: Effect.fn(function* turnOn(account: VaultAccount) {
      const ready = yield* turn.withPermit(
        Effect.gen(function* switchOn() {
          yield* signIn(account)
          store.set('turnedOff', false)
          return yield* restart({ account, kind: 'switch' })
        })
      )
      if (Option.isSome(ready)) {
        yield* Deferred.await(ready.value)
      }
      return getStatus()
    }),
  }
})

export class MachineHost extends Context.Service<
  MachineHost,
  Effect.Success<typeof make>
>()('desktop/MachineHost') {
  static readonly layer = Layer.effect(this, make)
}
