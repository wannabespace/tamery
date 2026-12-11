import { eq, useLiveQuery } from '@tanstack/react-db'
import { useSubscription } from 'seitu/react'

import { chatTarget } from '~/core/chat/stores'
import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'
import { useRunsOnMachines } from '~/core/machine/runs-on'
import { getEngineLabel } from '~/modules/connections/engine-label'
import { useWorkspaces } from '~/modules/workspace/use-workspaces'

export const useChatTargets = () => {
  const { connectionsCollection, connectionsResourcesCollection } =
    getCollections()
  const { active } = useWorkspaces()
  const getRunsOn = useRunsOnMachines()
  const { data } = useLiveQuery({
    query: (q) =>
      q
        .from({ resources: connectionsResourcesCollection })
        .innerJoin(
          { connections: connectionsCollection },
          ({ connections, resources }) =>
            eq(resources.connectionId, connections.id)
        )
        .where(({ connections }) =>
          eq(connections.workspaceId, active?.id ?? '')
        )
        .orderBy(({ connections }) => connections.name)
        .select(({ connections, resources }) => ({
          connection: connections,
          resource: resources,
        })),
  })
  const picked = useSubscription(chatTarget)
  const targets = data
    .filter(
      ({ connection }) =>
        getAvailability(connection, null, getRunsOn(connection.id)).status !==
        'unsupported'
    )
    .map(({ connection, resource }) => ({
      connectionName: connection.name,
      engine: getEngineLabel(connection.type, connection.provider),
      id: resource.id,
      resourceName: resource.name,
    }))
  return {
    pick: (id: string) => chatTarget.set(id),
    selected: targets.find(({ id }) => id === picked) ?? targets[0] ?? null,
    targets,
  }
}
