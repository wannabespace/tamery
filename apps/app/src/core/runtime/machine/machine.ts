import { formatBrowserName } from '@tamery/shared/device-label'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Unauthorized } from '@tamery/shared/errors/http'
import {
  NeedsSecrets,
  Unconfirmed,
  UnknownHostKey,
} from '@tamery/shared/errors/machine'
import type { MachineHostKey, MachineId } from '@tamery/shared/machine'
import { machineIdSchema, machineKey } from '@tamery/shared/machine'
import { runRpc } from '@tamery/shared/rpc-client'
import { omit, silently, toError } from '@tamery/shared/utils'
import { Effect, Redacted, Result } from 'effect'
import { memoize } from 'memoza'

import { getCollections } from '~/core/collections'
import { bearerToken, getSessionUser } from '~/lib/auth'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'
import { runtime } from '~/lib/runtime'

import type { MachineClient } from './client'
import {
  createMachineClient,
  getMachineClient,
  mapCalls,
  parseMachineUrl,
} from './client'
import type { MachineError } from './errors'
import {
  MachineUnreachable,
  PairingFailed,
  UnconfirmedConnectionError,
} from './errors'
import { machineHostKeys } from './host-keys'
import type { MachinePairing } from './pairing'
import {
  clearMachinePairing,
  getMachineRoute,
  getThisMachineId,
  machineAsks,
  machinePairings,
} from './pairing'
import { ensureConnected, forget, statusQueryOptions, toStatus } from './status'

/** WARN(security): Send a full string only when the user saved or allowed it here: the machine runs a file or machine login only as this user saved it. */
const getCompleteString = Effect.fn(function* getCompleteString(
  connectionId: string,
  savedHere: boolean
) {
  const { connectionsCollection, connectionStringsCollection } =
    getCollections()
  const connection = connectionsCollection.get(connectionId)
  const stored = connectionStringsCollection.get(connectionId)
  const complete =
    (savedHere || (!!connection && connection.syncType !== SyncType.Cloud)) &&
    !!stored &&
    stored.missingSecrets.length === 0 &&
    (stored.isPasswordPopulated || !connection?.isPasswordExists)
  return complete
    ? yield* connectionStringsCollection.utils.decrypt(connectionId)
    : null
})

type PairedClient = MachineClient<
  Error | MachineError | MachineUnreachable | UnconfirmedConnectionError
>

const sendStoredSecrets = Effect.fn(function* sendStoredSecrets(
  client: PairedClient,
  connectionId: string
) {
  const connectionString = yield* Effect.tryPromise({
    catch: toError,
    try: () => runtime.runPromise(getCompleteString(connectionId, false)),
  })
  if (connectionString) {
    yield* client.machine.saveSecrets({
      connectionId,
      connectionString: Redacted.value(connectionString),
    })
  }
  return !!connectionString
})

const trustHostKey = Effect.fn(function* trustHostKey(
  client: PairedClient,
  machineId: MachineId,
  hostKey: MachineHostKey
) {
  const trusted = yield* Effect.promise(() =>
    machineHostKeys.ask(machineId, hostKey)
  )
  if (trusted) {
    yield* client.machine.trustHostKey(hostKey)
  }
  return trusted
})

const answerOrAsk = Effect.fn(function* answerOrAsk(
  pairing: MachinePairing,
  call: Effect.Effect<unknown, unknown>
) {
  yield* ensureConnected(pairing)
  const first = yield* Effect.result(call)
  const asked = Result.isFailure(first) ? first.failure : null
  const client = getPairedClient(pairing)
  const answered =
    (asked instanceof NeedsSecrets &&
      (yield* sendStoredSecrets(client, asked.connectionId))) ||
    (asked instanceof UnknownHostKey &&
      (yield* trustHostKey(client, pairing.machineId, asked.hostKey)))
  const outcome = answered ? yield* Effect.result(call) : first
  if (Result.isSuccess(outcome)) {
    return outcome.success
  }
  const error = outcome.failure
  if (error instanceof Unauthorized) {
    return yield* Effect.fail(forget(pairing))
  }
  if (error instanceof Unconfirmed) {
    return yield* new UnconfirmedConnectionError({
      connectionId: error.connectionId,
      message: error.message,
    })
  }
  if (error instanceof NeedsSecrets) {
    const { connectionId, fields } = error
    machineAsks.set((asks) => ({ ...asks, [connectionId]: fields }))
  } else {
    yield* Effect.promise(() =>
      queryClient.invalidateQueries({
        queryKey: statusQueryOptions(pairing).queryKey,
      })
    )
  }
  if (error instanceof MachineUnreachable) {
    yield* ensureConnected(pairing)
  }
  return yield* Effect.fail(error)
})

const getPairedClient = memoize((pairing: MachinePairing): PairedClient =>
  mapCalls(createMachineClient(pairing.url, pairing.secret), (call) =>
    answerOrAsk(pairing, call)
  )
)

const findMachineUrl = Effect.fn(function* findMachineUrl(
  urls: string[],
  machineId: MachineId
) {
  const origins = urls.flatMap((url) => parseMachineUrl(url) ?? [])
  if (origins.length === 0) {
    return yield* new PairingFailed({
      message:
        'Tamery pairs only with a machine on this computer or at an https:// address.',
    })
  }
  const answers = yield* Effect.forEach(
    origins,
    (origin) =>
      getMachineClient(origin)
        .machine.hello({ browserId: null, nonce: machineKey.nonce() })
        .pipe(
          Effect.map((info) => ({ isOther: info.id !== machineId, origin })),
          Effect.result
        ),
    { concurrency: 'unbounded' }
  )
  const reached = answers
    .filter(Result.isSuccess)
    .find(({ success }) => !success.isOther)
  if (reached) {
    return reached.success.origin
  }
  const failed = answers.find(Result.isFailure)
  if (failed) {
    return yield* Effect.fail(failed.failure)
  }
  return yield* new PairingFailed({
    message: `Another machine answers at ${origins.join(', ')}.`,
  })
})

const unpair = async (pairing: MachinePairing) => {
  await silently(() => runRpc(getPairedClient(pairing).machine.unpair()))
  clearMachinePairing(pairing)
  posthog.capture('machine_unpaired')
}

const getThisComputerAccount = async () => {
  const [user, token] = [await getSessionUser(), bearerToken.get()]
  return user && token ? { email: user.email, id: user.id, token } : null
}

export const machine = {
  client: getPairedClient,
  keepFoundPassword: Effect.fn(function* keepFoundPassword(input: {
    connectionId: string
    connectionString: string
    found: string
  }) {
    const pairing = getMachineRoute(input.connectionId)?.pairing
    const kept =
      !!pairing &&
      (yield* getPairedClient(pairing).localDatabases.keepPassword(input))
    if (!kept) {
      return yield* Effect.fail(
        new Error(
          "The machine couldn't keep this database's saved password. Enter it in the connection."
        )
      )
    }
    posthog.capture('machine_local_password_kept')
  }),
  pair: Effect.fn(function* pair({
    browserNonce,
    machineId,
    urls,
  }: {
    browserNonce: string
    machineId: MachineId
    urls: string[]
  }) {
    const user = yield* Effect.promise(() => getSessionUser())
    if (!user) {
      return yield* new PairingFailed({
        message: 'Sign in to connect a machine.',
      })
    }
    const origin = yield* findMachineUrl(urls, machineId)
    // WARN(security): Both nonces name the URL this browser calls: a machine reached through a relay at another one attests its own.
    yield* Effect.tryPromise({
      catch: toError,
      try: () =>
        orpc.account.machine.attest.call({ nonce: browserNonce, origin }),
    })
    const nonce = machineKey.nonce()
    const { info, ...paired } = yield* getMachineClient(origin).machine.pair({
      browserNonce,
      label: formatBrowserName(navigator.userAgent),
      nonce,
      userId: user.id,
    })
    const verified = yield* Effect.tryPromise({
      catch: toError,
      try: () => orpc.account.machine.verify.call({ nonce, origin }),
    })
    // WARN(security): The machine's own account check proves nothing, since any server can pass it: only Tamery knows whom the machine signed in as.
    if (!verified) {
      return yield* new PairingFailed({
        message:
          'This machine is not signed in to your Tamery account, or answered from another address.',
      })
    }
    const pairing = {
      ...paired,
      machineId: machineIdSchema.parse(info.id),
      name: info.name,
      url: origin,
    }
    const replaced = machinePairings.get()[info.id]
    if (replaced) {
      clearMachinePairing(replaced)
    }
    queryClient.setQueryData(
      statusQueryOptions(pairing).queryKey,
      toStatus(info)
    )
    machinePairings.set((all) => ({ ...all, [info.id]: pairing }))
    // WARN(engine): Drop what failed for want of this pairing, or an error boundary keeps it failed.
    const { connectionMachinesCollection, connectionStringsCollection } =
      getCollections()
    for (const row of connectionMachinesCollection.toArray) {
      if (row.machineId === info.id) {
        connectionStringsCollection.utils.dropQueries(row.connectionId)
      }
    }
    return pairing
  }),
  saveSecrets: Effect.fn(function* saveSecrets(connectionId: string) {
    const pairing = getMachineRoute(connectionId)?.pairing
    const connectionString =
      pairing && (yield* getCompleteString(connectionId, true))
    if (!(pairing && connectionString)) {
      return false
    }
    machineAsks.set((asks) => omit(asks, [connectionId]))
    yield* getPairedClient(pairing).machine.saveSecrets({
      connectionId,
      connectionString: Redacted.value(connectionString),
    })
    posthog.capture('machine_secrets_saved')
    return true
  }),
  /** WARN(security): Revokes the secret on the machine before forgetting it here, so a copy taken from this browser stops working too. */
  unpair,
  unpairAll: () =>
    Promise.all(Object.values(machinePairings.get()).map(unpair)),
  startThisComputer: async () => {
    const account = await getThisComputerAccount()
    if (window.electron && account) {
      await window.electron.machine.enable(account)
    }
  },
  saveThisComputerAddress: async ({
    draftToken,
    publicUrl,
  }: {
    draftToken: string | null
    publicUrl: string | null
  }) => {
    const account = await getThisComputerAccount()
    if (!window.electron || !account) {
      throw new Error('Sign in to use this computer from your other devices.')
    }
    if (account.token !== draftToken) {
      throw new Error(
        'You signed in again since you typed this address. Type it again.'
      )
    }
    await window.electron.machine.setPublicUrl({ account, publicUrl })
  },
  turnThisComputerOn: async () => {
    const account = await getThisComputerAccount()
    if (!window.electron || !account) {
      throw new Error('Sign in to use this computer from your other devices.')
    }
    const status = await window.electron.machine.turnOn(account)
    if (status.turnedOff) {
      return
    }
    if (status.status === 'failed') {
      throw new Error(status.message)
    }
    if (status.status !== 'on') {
      throw new Error('This computer’s machine stopped before it started.')
    }
  },
  turnThisComputerOff: async () => {
    await window.electron?.machine.turnOff()
  },
  forgetThisComputer: async (signedOutToken: string | null) => {
    const id = getThisMachineId()
    await window.electron?.machine.forget(signedOutToken)
    if (id !== null) {
      await silently(() => orpc.machines.remove.call({ id }))
    }
  },
}
