import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema } from '@tamery/shared/machine'
import { toError } from '@tamery/shared/utils'
import {
  EDITOR_ROLES,
  isDefaultWorkspaceMetadata,
} from '@tamery/shared/workspace'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { Effect } from 'effect'
import { toast } from 'sonner'

import { queryClient, trackMutation } from '~/core/api/query-client'
import {
  getCollections,
  mutateOffline,
  useCollections,
} from '~/core/collections'
import { machine } from '~/core/runtime/machine/machine'
import type { RunsOn } from '~/core/runtime/machine/pairing'
import {
  isMachine,
  THIS_COMPUTER,
  useConnectionRunsOn,
  useMachines,
  useThisMachineId,
} from '~/core/runtime/machine/pairing'
import { runtime } from '~/core/runtime/runtime'

interface TeammateRoute {
  connectionId: string
  machineId: MachineId | null
}

const setRoute = ({ connectionId, machineId }: TeammateRoute) =>
  Effect.tryPromise({
    catch: toError,
    try: () =>
      mutateOffline(() => {
        getCollections().connectionsCollection.update(connectionId, (draft) => {
          draft.workspaceMachineId = machineId
        })
      }).when('settled'),
  })

/** WARN(security): The machine's list bounds what teammates run there: it grows before the route does, and shrinks after the route is gone, whether or not the machine answers. */
const routeTeammates = Effect.fn(function* routeTeammates(
  route: TeammateRoute & { sharedFrom: MachineId | null }
) {
  if (route.machineId) {
    yield* machine.shareConnection({
      connectionId: route.connectionId,
      machineId: route.machineId,
      shared: true,
    })
    return yield* setRoute(route)
  }
  yield* setRoute(route)
  if (route.sharedFrom) {
    yield* Effect.ignore(
      machine.shareConnection({
        connectionId: route.connectionId,
        machineId: route.sharedFrom,
        shared: false,
      })
    )
  }
})

const teammatesMutation = (connectionId: string) =>
  trackMutation(
    'connection_teammates_set',
    (route: TeammateRoute & { sharedFrom: MachineId | null }) => ({
      shared: route.machineId !== null,
    }),
    {
      mutationFn: (route: TeammateRoute & { sharedFrom: MachineId | null }) =>
        runtime.runPromise(routeTeammates(route)),
      mutationKey: ['connection-teammates', connectionId],
    }
  )

const getOwnMachineId = (runsOn: RunsOn, thisMachineId: string | null) => {
  if (runsOn === THIS_COMPUTER) {
    return thisMachineId
  }
  return isMachine(runsOn) ? runsOn : null
}

export type TeammateSharing = NonNullable<ReturnType<typeof useTeammateSharing>>

export const useTeammateSharing = (connectionId: string | null) => {
  const { connectionsCollection, workspacesCollection } = useCollections()
  const { data: connection } = useLiveQuery(
    (q) =>
      q
        .from({ row: connectionsCollection })
        .where(({ row }) => eq(row.id, connectionId))
        .findOne(),
    [connectionId]
  )
  const { data: workspace } = useLiveQuery(
    (q) =>
      q
        .from({ row: workspacesCollection })
        .where(({ row }) => eq(row.id, connection?.workspaceId ?? null))
        .findOne(),
    [connection?.workspaceId]
  )
  const runsOn = useConnectionRunsOn(connectionId)
  const thisMachineId = useThisMachineId()
  const machines = useMachines()
  const names = new Map<string, string>([
    ...(thisMachineId ? [[thisMachineId, 'this computer'] as const] : []),
    ...machines.map(({ id, name }) => [id, name] as const),
  ])
  const shared = connection?.workspaceMachineId ?? null
  const isOthers = !!shared && !names.has(shared)
  const machineId = isOthers ? null : getOwnMachineId(runsOn, thisMachineId)
  const machineName = machineId && names.get(machineId)
  if (
    !connection ||
    !(isOthers || machineName) ||
    !workspace ||
    !EDITOR_ROLES.includes(workspace.role) ||
    isDefaultWorkspaceMetadata(workspace.metadata)
  ) {
    return null
  }
  const sharedFrom = shared && !isOthers ? machineIdSchema.parse(shared) : null
  const set = (next: MachineId | null) => {
    const mutation = teammatesMutation(connection.id)
    if (queryClient.isMutating({ mutationKey: mutation.mutationKey }) > 0) {
      return
    }
    toast.promise(
      queryClient
        .getMutationCache()
        .build(queryClient, mutation)
        .execute({ connectionId: connection.id, machineId: next, sharedFrom }),
      {
        error: (error: Error) => error.message,
        success: next
          ? 'Teammates run it here too'
          : 'Teammates no longer run it there',
      }
    )
  }
  return {
    isOthers,
    isShared: isOthers || (!!machineId && shared === machineId),
    machineName: machineName ?? null,
    stop: () => set(null),
    toggle: () =>
      set(
        isOthers || (machineId && shared === machineId) || !machineId
          ? null
          : machineIdSchema.parse(machineId)
      ),
  }
}
