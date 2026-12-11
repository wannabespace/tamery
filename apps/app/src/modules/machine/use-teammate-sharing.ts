import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema } from '@tamery/shared/machine'
import {
  EDITOR_ROLES,
  isDefaultWorkspaceMetadata,
} from '@tamery/shared/workspace'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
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

const setTeammateMachine = async ({
  connectionId,
  machineId,
  shared,
}: {
  connectionId: string
  machineId: MachineId
  shared: boolean
}) => {
  await runtime.runPromise(
    machine.shareConnection({ connectionId, machineId, shared })
  )
  mutateOffline(() => {
    getCollections().connectionsCollection.update(connectionId, (draft) => {
      draft.workspaceMachineId = shared ? machineId : null
    })
  })
  posthog.capture('connection_teammates_set', { shared })
}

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
  const machineId =
    shared && names.has(shared)
      ? shared
      : getOwnMachineId(runsOn, thisMachineId)
  const machineName = machineId && names.get(machineId)
  if (
    !connection ||
    !machineId ||
    !machineName ||
    !workspace ||
    !EDITOR_ROLES.includes(workspace.role) ||
    isDefaultWorkspaceMetadata(workspace.metadata)
  ) {
    return null
  }
  return {
    isShared: shared === machineId,
    machineName,
    toggle: () => {
      toast.promise(
        setTeammateMachine({
          connectionId: connection.id,
          machineId: machineIdSchema.parse(machineId),
          shared: shared !== machineId,
        }),
        { error: (error: Error) => error.message }
      )
    },
  }
}
