import type { RemoteAgentPrompt } from '@tamery/shared/ai/remote-agent'
import { formatBrowserName } from '@tamery/shared/auth/device-label'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Unauthorized } from '@tamery/shared/errors/http'
import {
  MachineOffline,
  NeedsSecrets,
  PairingFailed,
  Unconfirmed,
  UnknownHostKey,
} from '@tamery/shared/errors/machine'
import type { MachineHostKey, MachineId } from '@tamery/shared/machine'
import { MACHINE_PROTOCOL, machineKey } from '@tamery/shared/machine'
import { machineLink } from '@tamery/shared/machine-link'
import { pairMachine } from '@tamery/shared/machine-pairing'
import { omit, silently, toError } from '@tamery/shared/utils'
import { Effect, Redacted, Result, Stream } from 'effect'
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
  runMachineAgent,
  toMachineAddress,
} from './client'
import type { MachineError } from './errors'
import {
  FoundPasswordNotKept,
  MachineUnreachable,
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
import { machinePairingCodes } from './pairing-codes'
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
    // WARN(race): Exact, or it refetches and awaits a query under this key that made this call, so that query never settles.
    yield* Effect.promise(() =>
      queryClient.invalidateQueries({
        exact: true,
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
  const [origin] = urls.flatMap((url) => parseMachineUrl(url) ?? [])
  if (!origin) {
    return yield* new PairingFailed({ message: new MachineOffline().message })
  }
  const info = yield* machineCalls({
    link: null,
    secret: null,
    url: origin,
  }).GreetMachine({ browserId: null, nonce: machineKey.nonce() })
  if (info.id !== machineId) {
    return yield* new PairingFailed({
      message: `Another machine answers at ${origin}.`,
    })
  }
  return origin
})

/** WARN(security): A machine on this computer comes first, so it never touches the relay. */
const findRoute = Effect.fn(function* findRoute(
  urls: readonly string[],
  machineId: MachineId,
  userId: string
) {
  const direct = yield* Effect.result(findMachineUrl(urls, machineId))
  if (Result.isSuccess(direct)) {
    return { link: null, owner: null, url: direct.success }
  }
  const link = yield* Effect.tryPromise({
    catch: () =>
      new PairingFailed({
        message:
          'Tamery could not look up how to reach the machine. Try again.',
      }),
    try: () => rpc.GetMachineLink.call({ machineId }),
  })
  const owner =
    link && link.ownerId !== userId
      ? { id: link.ownerId, name: link.ownerName }
      : null
  if (owner && !link?.publicKey) {
    return yield* new PairingFailed({
      message: 'Its owner’s computer is offline.',
    })
  }
  if (!link?.publicKey) {
    const localNetwork =
      direct.failure instanceof MachineUnreachable && !window.electron
        ? ' If it runs on this computer, allow local network access for this site in the browser’s settings.'
        : ''
    return yield* new PairingFailed({
      message: `Your other devices reach a machine only through its end-to-end encrypted link, which this one hasn’t opened. Update Tamery on that computer to the latest version and keep it running, then try again.${localNetwork}`,
    })
  }
  return {
    link: { key: link.publicKey, machineId },
    owner,
    url: machineLink.origin(machineId),
  }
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
  /** WARN(security): After a fresh \`hello\` proof, like every paired call, so the turn goes only to the machine this browser paired with. */
  runAgent: (pairing: MachinePairing, prompt: RemoteAgentPrompt) =>
    Stream.unwrap(
      Effect.as(
        ensureConnected(pairing),
        runMachineAgent(toMachineAddress(pairing, pairing.secret), prompt)
      )
    ),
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
  pair: Effect.fn(function* pair({
    machineId,
    onCode,
    urls,
  }: {
    machineId: MachineId
    onCode: (code: string) => void
    urls: readonly string[]
  }) {
    const user = yield* Effect.promise(() => getSessionUser())
    if (!user) {
      return yield* new PairingFailed({
        message: 'Sign in to connect a machine.',
      })
    }
    const { link, owner, url } = yield* findRoute(urls, machineId, user.id)
    const { info, ...paired } = yield* pairMachine({
      attest: (attestation) =>
        Effect.tryPromise({
          catch: toError,
          try: () => rpc.AttestMachine.call(attestation),
        }),
      calls: machineCalls({ link, secret: null, url }),
      confirmCode: (question) =>
        Effect.promise(() => machinePairingCodes.confirm(question)),
      identify: (attestation) =>
        Effect.tryPromise({
          catch: toError,
          try: () => rpc.IdentifyMachineAttestation.call(attestation),
        }),
      label: formatBrowserName(navigator.userAgent),
      link,
      machineId,
      onCode,
      owner,
      revoke: (secret) => machineCalls({ link, secret, url }).UnpairBrowser(),
      url,
      userId: user.id,
    })
    const pairing: MachinePairing = {
      ...paired,
      ...(link && { linkKey: link.key }),
      ...(owner && { teammateOf: owner.name }),
      machineId,
      name: owner ? `${owner.name}’s computer` : info.name,
      url,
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
    const info = yield* ensureConnected(pairing)
    if (shared && info.protocol < MACHINE_PROTOCOL) {
      return yield* new PairingFailed({
        message: 'Update the machine on that computer to let teammates use it.',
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
