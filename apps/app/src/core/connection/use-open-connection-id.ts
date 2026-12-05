import { eq, useLiveQuery } from '@tanstack/react-db'
import { useParams } from '@tanstack/react-router'

import { useCollections } from '~/core/collections'

export const useOpenConnectionId = () => {
  const { resourceId } = useParams({ strict: false })
  const { connectionsResourcesCollection } = useCollections()
  const { data: resource } = useLiveQuery({
    query: (q) =>
      resourceId
        ? q
            .from({ r: connectionsResourcesCollection })
            .where(({ r }) => eq(r.id, resourceId))
            .findOne()
        : null,
  })
  return resource?.connectionId ?? null
}
