import { formatBrowserName } from '@tamery/shared/auth/device-label'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Unauthorized } from '@tamery/shared/errors/http'
import {
  MachineOffline,
  NeedsSecrets,
  Unconfirmed,
  UnknownHostKey,
} from '@tamery/shared/errors/machine'
import type { MachineHostKey, MachineId } from '@tamery/shared/machine'
import { machineIdSchema, machineKey } from '@tamery/shared/machine'
import { machineLinkOrigin } from '@tamery/shared/machine-link'
import { omit, silently, toError } from '@tamery/shared/utils'
import { Effect, Redacted, Result } from 'effect'
import { useEffect } from 'react'

import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import { bearerToken, getSessionUser } from '~/core/auth/auth'
import { getCollections, useCollections } from '~/core/collections'
import { runtime } from '~/core/runtime/runtime'

import type { MachineCalls, MachineClients } from './client'
import {
  machineCalls,
  mapCalls,
  parseMachineUrl,
  toMachineAddress,
} from './client'
import type { MachineError } from './errors'
import {
  FoundPasswordNotKept,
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

type PairedClient = MachineCalls<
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
    yield* client.SaveSecrets({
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
    yield* client.TrustHostKey(hostKey)
  }
  return trusted
})

const answerOrAsk = Effect.fn(function* answerOrAsk(
  pairing: MachinePairing,
  call: Effect.Effect<unknown, unknown, MachineClients>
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

const getPairedClient = (pairing: MachinePairing): PairedClient =>
  mapCalls(machineCalls(toMachineAddress(pairing, pairing.secret)), (call) =>
    answerOrAsk(pairing, call)
  )

const findMachineUrl = Effect.fn(function* findMachineUrl(
  urls: readonly string[],
  machineId: MachineId
) {
  const origins = urls.flatMap((url) => parseMachineUrl(url) ?? [])
  if (origins.length === 0) {
    return yield* new PairingFailed({
      message:
        urls.length === 0
          ? new MachineOffline().message
          : 'Tamery pairs only with a machine on this computer or at an https:// address.',
    })
  }
  const answers = yield* Effect.forEach(
    origins,
    (origin) =>
      machineCalls({ link: null, secret: null, url: origin })
        .GreetMachine({ browserId: null, nonce: machineKey.nonce() })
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

const revokePairing = Effect.fn(function* revokePairing(
  pairing: MachinePairing
) {
  yield* Effect.ignoreCause(getPairedClient(pairing).UnpairBrowser())
  clearMachinePairing(pairing)
})

const unpair = async (pairing: MachinePairing) => {
  await runtime.runPromise(revokePairing(pairing))
  posthog.capture('machine_unpaired')
}

/** WARN(engine): `includeInitialState`, or TanStack DB never reports the delete of a row loaded before the subscription. */
export const unpairRemovedMachines = (
  machines: ReturnType<typeof getCollections>['machinesCollection']
) =>
  machines.subscribeChanges(
    (changes) => {
      for (const change of changes) {
        const pairing =
          change.type === 'delete' &&
          // WARN(engine): A tab following another reloads by deleting and reinserting every row: only a row still gone was removed.
          !machines.has(change.key) &&
          machinePairings.get()[change.key]
        if (pairing) {
          void runtime.runPromise(revokePairing(pairing))
        }
      }
    },
    { includeInitialState: true }
  )

export const useUnpairRemovedMachines = () => {
  const { machinesCollection } = useCollections()
  useEffect(() => {
    const subscription = unpairRemovedMachines(machinesCollection)
    return () => subscription.unsubscribe()
  }, [machinesCollection])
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
    const route = getMachineRoute(input.connectionId)
    const pairing = route?.isTeammate ? null : route?.pairing
    const kept =
      !!pairing && (yield* getPairedClient(pairing).KeepFoundPassword(input))
    if (!kept) {
      return yield* Effect.fail(new FoundPasswordNotKept())
    }
    posthog.capture('machine_local_password_kept')
  }),
  findLink: (machineId: MachineId) =>
    Effect.tryPromise(() => rpc.GetMachineLink.call({ machineId })).pipe(
      Effect.orElseSucceed(() => null)
    ),
  /** WARN(security): `linkKey` is the key the user's code was made from; the pairing pins it, never a key the API returns later. */
  pair: Effect.fn(function* pair({
    browserNonce,
    linkKey,
    machineId,
    owner,
    urls,
  }: {
    browserNonce: string
    linkKey: string | null
    machineId: MachineId
    owner: { id: string; name: string } | null
    urls: readonly string[]
  }) {
    const user = yield* Effect.promise(() => getSessionUser())
    if (!user) {
      return yield* new PairingFailed({
        message: 'Sign in to connect a machine.',
      })
    }
    const teammateOf = owner?.name ?? null
    if (teammateOf && !linkKey) {
      return yield* new PairingFailed({
        message: `${teammateOf}’s computer is offline.`,
      })
    }
    const link = linkKey ? { key: linkKey, machineId } : null
    const origin = link
      ? machineLinkOrigin(machineId)
      : yield* findMachineUrl(urls, machineId)
    // WARN(security): Both nonces name the URL this browser calls: a machine reached through a relay at another one attests its own.
    yield* Effect.tryPromise({
      catch: toError,
      try: () => rpc.AttestMachine.call({ nonce: browserNonce, origin }),
    })
    const nonce = machineKey.nonce()
    const { info, ...paired } = yield* machineCalls({
      link,
      secret: null,
      url: origin,
    }).PairBrowser({
      browserNonce,
      label: formatBrowserName(navigator.userAgent),
      nonce,
      userId: user.id,
    })
    const attester = yield* Effect.tryPromise({
      catch: toError,
      try: () => rpc.IdentifyMachineAttestation.call({ nonce, origin }),
    })
    // WARN(security): The machine's own account check proves nothing, since any server can pass it: only Tamery knows whom the machine signed in as.
    if (attester?.id !== (owner?.id ?? user.id)) {
      return yield* new PairingFailed({
        message: teammateOf
          ? `This computer is not signed in to ${teammateOf}’s Tamery account.`
          : 'This machine is not signed in to your Tamery account, or answered from another address.',
      })
    }
    const pairing: MachinePairing = {
      ...paired,
      ...(linkKey && { linkKey }),
      ...(teammateOf && { teammateOf }),
      machineId: machineIdSchema.parse(info.id),
      name: teammateOf ? `${teammateOf}’s computer` : info.name,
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
    const route = getMachineRoute(connectionId)
    const pairing = route?.isTeammate ? null : route?.pairing
    const connectionString =
      pairing && (yield* getCompleteString(connectionId, true))
    if (!(pairing && connectionString)) {
      return false
    }
    machineAsks.set((asks) => omit(asks, [connectionId]))
    yield* getPairedClient(pairing).SaveSecrets({
      connectionId,
      connectionString: Redacted.value(connectionString),
    })
    posthog.capture('machine_secrets_saved')
    return true
  }),
  /** WARN(security): The machine's own list bounds what teammates run there, so it changes before the synced route does. */
  shareConnection: Effect.fn(function* shareConnection({
    connectionId,
    machineId,
    shared,
  }: {
    connectionId: string
    machineId: MachineId
    shared: boolean
  }) {
    if (window.electron && machineId === getThisMachineId()) {
      const { share } = window.electron.machine
      return yield* Effect.tryPromise({
        catch: toError,
        try: () => share({ connectionId, shared }),
      })
    }
    const pairing = machinePairings.get()[machineId]
    if (!pairing) {
      return yield* new PairingFailed({
        message: 'Connect this app to that machine first.',
      })
    }
    yield* getPairedClient(pairing).ShareConnection({ connectionId, shared })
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
      await silently(() => rpc.RemoveMachine.call({ id }))
    }
  },
}
