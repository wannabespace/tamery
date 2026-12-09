import type { Dialect } from '@tamery/shared/enums/connection-type'

import { queryClient } from '~/core/api/query-client'
import type { ConnectionResource } from '~/core/connection/sync'
import { resourceColumnsQueryKey } from '~/core/queries/tables/columns'
import { getQueryLanguage } from '~/core/runtime/language'

export const refreshCatalog = (connectionResource: ConnectionResource) => {
  queryClient.removeQueries({
    queryKey: resourceColumnsQueryKey({ connectionResource }),
    type: 'inactive',
  })
  return queryClient.invalidateQueries({
    queryKey: ['connection-resource', connectionResource.id],
  })
}

export const refreshAfterRun = (
  connectionResource: ConnectionResource,
  dialect: Dialect,
  text: string
) => {
  const language = getQueryLanguage(dialect)
  if (language.invalidatesCatalog(text)) {
    void refreshCatalog(connectionResource)
  } else if (language.writesData(text)) {
    // WARN(sync): Keep in sync with resourceTableDataQueryKey: every row-data key starts with this prefix.
    void queryClient.invalidateQueries({
      queryKey: ['connection-resource', connectionResource.id, 'schema'],
    })
  }
}
