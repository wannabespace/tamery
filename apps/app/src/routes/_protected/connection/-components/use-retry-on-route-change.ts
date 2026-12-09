import { useEffect, useEffectEvent } from 'react'

import { getCollections } from '~/core/collections'
import { useConnectionParams } from '~/core/connection/route'
import type { MachineRoute } from '~/core/runtime/machine/pairing'
import {
  getConnectionRunsOn,
  getMachineRoute,
  machinePairings,
} from '~/core/runtime/machine/pairing'

const toRouteKey = (runsOn: string, browserId: string | undefined) =>
  `${runsOn} ${browserId}`

export const useRetryOnRouteChange = (
  retry: () => void,
  failedRoute: MachineRoute | null
) => {
  const { resourceId } = useConnectionParams()
  const onRouteChange = useEffectEvent(retry)
  useEffect(() => {
    const { connectionMachinesCollection, connectionsResourcesCollection } =
      getCollections()
    const getRouteKey = () => {
      const connectionId =
        connectionsResourcesCollection.get(resourceId)?.connectionId
      return (
        connectionId &&
        toRouteKey(
          getConnectionRunsOn(connectionId),
          getMachineRoute(connectionId)?.pairing?.browserId
        )
      )
    }
    // WARN(race): A query keeps its error after Runs on changes, so the boundary can mount on the new route; compare with the one that failed.
    const failedOn = failedRoute
      ? toRouteKey(failedRoute.machineId, failedRoute.pairing?.browserId)
      : getRouteKey()
    const retryIfChanged = () => {
      const current = getRouteKey()
      if (current && current !== failedOn) {
        onRouteChange()
      }
    }
    const rows = connectionMachinesCollection.subscribeChanges(retryIfChanged)
    const unsubscribe = machinePairings.subscribe(retryIfChanged)
    retryIfChanged()
    return () => {
      rows.unsubscribe()
      unsubscribe()
    }
  }, [resourceId, failedRoute])
}
