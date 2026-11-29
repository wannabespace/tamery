import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { configFiles } from '@tamery/cli/src/config-files'
import type { VaultAccount } from '@tamery/cli/src/vault'
import { PORTS } from '@tamery/shared/ports'
import { silently } from '@tamery/shared/utils'
import { Result } from 'better-result'
import type { UtilityProcess } from 'electron'
import {
  app,
  BrowserWindow,
  dialog,
  safeStorage,
  utilityProcess,
} from 'electron'

import type {
  MachineAccount,
  MachineProcessReply,
  MachineProcessRequest,
} from '../machine'
import { createPrivateStore } from './private-store'

const KEY_BYTES = 32

const store = createPrivateStore<{
  accountId?: string
  enabled: boolean
  publicUrl: string | null
  signedOutToken?: string
  // oxlint-disable-next-line tamery/no-comments
  /** The user's **Turn off**, kept across sign-out: sign-in starts the machine unless it is set. */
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

let state: MachineState = { status: 'off' }
let child: UtilityProcess | null = null
let id: string | null = null

// oxlint-disable-next-line tamery/no-comments
/** Its own folder, never the CLI's: a `tamery logout` there must not sign this app's machine out. */
const getConfigDir = () => path.join(app.getPath('userData'), 'machine')

const getVaultKey = async () => {
  const wrapped = store.get('wrappedKey')
  if (wrapped) {
    return safeStorage
      .decryptStringAsync(Buffer.from(wrapped, 'base64'))
      .then(({ result }) => result)
  }
  const key = randomBytes(KEY_BYTES).toString('base64')
  const sealed = await safeStorage.encryptStringAsync(key)
  store.set('wrappedKey', sealed.toString('base64'))
  return key
}

const askApproval = async ({
  code,
  label,
}: {
  code: string
  label: string
}) => {
  app.focus({ steal: true })
  const { response } = await dialog.showMessageBox({
    buttons: ['Don’t Allow', 'Allow'],
    cancelId: 0,
    defaultId: 0,
    detail: `Allow ${label} to run queries on this computer, with its files, SSH keys and credentials? Only if Tamery shows ${code}.`,
    message: 'Allow a browser to use this computer?',
    type: 'question',
  })
  return response === 1
}

const send = (forked: UtilityProcess, request: MachineProcessRequest) =>
  forked.postMessage(request)

// oxlint-disable-next-line tamery/no-comments
/** Read, never minted here: `null` until the machine first starts. */
const readMachineId = () => {
  const saved = Result.try(() =>
    readFileSync(
      path.join(getConfigDir(), path.basename(configFiles.machineId)),
      'utf-8'
    )
  )
  return (saved.isOk() && saved.value.trim()) || null
}

// oxlint-disable-next-line tamery/no-comments
/** Synchronous, so the snapshots every window receives arrive in the order main changed them. */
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

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('base64')

const assertSignedIn = (account: VaultAccount) => {
  if (hashToken(account.token) === store.get('signedOutToken')) {
    throw new Error('You signed out. Sign in again to use this computer.')
  }
}

const signIn = (account: VaultAccount) => {
  assertSignedIn(account)
  const isNewOwner = store.get('accountId') !== account.id
  if (isNewOwner) {
    store.set({ accountId: account.id, publicUrl: null })
    publish()
  }
  return isNewOwner
}

let ready = Promise.resolve(null)

const start = async (account: MachineAccount) => {
  if (child) {
    return
  }
  setState({ status: 'starting' })
  const key = await Result.tryPromise(getVaultKey)
  if (key.isErr() || !key.value) {
    setState({
      message:
        'The keychain refused this computer’s machine key. Unlock it, then restart Tamery.',
      status: 'failed',
    })
    return
  }
  const settled = Promise.withResolvers<null>()
  ready = settled.promise
  const forked = utilityProcess.fork(
    path.join(import.meta.dirname, './machine.js'),
    [],
    {
      env: {
        ...process.env,
        // oxlint-disable-next-line tamery/no-comments
        // A utility process ignores `execArgv: ['--use-system-ca']`; without the keychain its `fetch` refuses portless's dev CA.
        NODE_USE_SYSTEM_CA: '1',
        TAMERY_CONFIG_DIR: getConfigDir(),
      },
      serviceName: 'Tamery Machine',
    }
  )
  child = forked
  forked.on('message', async (reply: MachineProcessReply) => {
    if (child !== forked) {
      return
    }
    if (reply.type === 'approval') {
      send(forked, {
        allowed: await askApproval(reply),
        id: reply.id,
        type: 'answer',
      })
    } else if (reply.type === 'listening') {
      id = readMachineId()
      setState({ registerError: null, status: 'on', url: reply.url })
      settled.resolve(null)
    } else if (reply.type === 'started') {
      setState({
        registerError: reply.registerError,
        status: 'on',
        url: reply.url,
      })
    } else {
      setState({ message: reply.message, status: 'failed' })
      forked.kill()
      settled.resolve(null)
    }
  })
  forked.on('error', (type, location) => {
    console.error('[Machine process]', type, location)
  })
  forked.once('exit', () => {
    settled.resolve(null)
    if (child !== forked) {
      return
    }
    child = null
    if (state.status !== 'failed') {
      setState({
        message:
          'This computer’s machine stopped unexpectedly. Turn it off and on again.',
        status: 'failed',
      })
    }
  })
  send(forked, {
    account,
    key: key.value,
    name: `${os.hostname().replace(/\.local$/u, '')} (desktop app)`,
    port: PORTS.DESKTOP_MACHINE,
    publicUrl: store.get('publicUrl'),
    type: 'start',
  })
}

// oxlint-disable-next-line tamery/no-comments
/** Resolves once the process exited, so a restart never finds the port still taken. */
const stop = async () => {
  const running = child
  child = null
  setState({ status: 'off' })
  if (running) {
    const exited = once(running, 'exit')
    running.kill()
    await exited
  }
}

let lifecycle: Promise<unknown> = Promise.resolve()

// oxlint-disable-next-line tamery/no-comments
/** `start` awaits the keychain before it holds `child`, so a change running alongside would fork a second process. */
const inTurn = <T>(change: () => Promise<T>) => {
  const turn = lifecycle.then(change)
  lifecycle = silently(() => turn)
  return turn
}

const restart = async (account: MachineAccount) => {
  await stop()
  store.set('enabled', true)
  await start(account)
}

export const machineHost = {
  enable: (account: VaultAccount) =>
    inTurn(async () => {
      const isNewOwner = signIn(account)
      if (!store.get('turnedOff') && (isNewOwner || !child)) {
        await restart({ account, kind: 'switch' })
      }
      return getStatus()
    }),
  setPublicUrl: ({
    account,
    publicUrl,
  }: {
    account: VaultAccount
    publicUrl: string | null
  }) => {
    const parsed = publicUrl === null ? null : URL.parse(publicUrl)
    if (
      publicUrl !== null &&
      (parsed?.protocol !== 'https:' || parsed.username || parsed.password)
    ) {
      throw new Error(
        'The address must be an https:// URL, such as https://my-mac.tail1234.ts.net.'
      )
    }
    return inTurn(async () => {
      assertSignedIn(account)
      if (account.id !== store.get('accountId')) {
        throw new Error(
          'Sign in as the account this computer’s machine runs for to change its address.'
        )
      }
      store.set('publicUrl', parsed?.origin ?? null)
      publish()
      if (child) {
        await restart({ kind: 'keep' })
      }
      return getStatus()
    })
  },
  renew: (account: VaultAccount) =>
    inTurn(async () => {
      assertSignedIn(account)
      if (store.get('enabled') && account.id === store.get('accountId')) {
        await restart({ account, kind: 'switch' })
      }
      return getStatus()
    }),
  turnOff: () =>
    inTurn(async () => {
      store.set({ enabled: false, turnedOff: true })
      await stop()
      return getStatus()
    }),
  // oxlint-disable-next-line tamery/no-comments
  /** Resolves once the worker listens or failed: a turn waiting on startup would hold sign-out and Turn off behind it. */
  turnOn: async (account: VaultAccount) => {
    await inTurn(async () => {
      signIn(account)
      store.set('turnedOff', false)
      await restart({ account, kind: 'switch' })
    })
    await ready
    return getStatus()
  },
  // oxlint-disable-next-line tamery/no-comments
  /** On sign-out, before anything else: the pairings, secrets, account and address it kept belong to the account leaving. */
  forget: (token: string | null) => {
    if (token) {
      store.set('signedOutToken', hashToken(token))
    }
    return inTurn(async () => {
      await stop()
      store.set({ enabled: false, publicUrl: null })
      store.delete('accountId')
      store.delete('wrappedKey')
      rmSync(getConfigDir(), { force: true, recursive: true })
      id = null
      publish()
    })
  },
  status: getStatus,
}

export const restoreMachine = () =>
  inTurn(async () => {
    id = readMachineId()
    if (store.get('enabled')) {
      await start({ kind: 'keep' })
    }
  })
