import { useMutation, useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { Effect, Redacted } from 'effect'
import { toast } from 'sonner'

import { useCollections } from '~/core/collections'
import { useConnectionContext } from '~/core/connection/route'
import { saveConnectionString } from '~/core/connection/save'
import { getConnectionRunsOn } from '~/core/runtime/machine/pairing'
import { runtime } from '~/core/runtime/runtime'
import { ConnectionPage } from '~/modules/connection-form/components/connection-page'
import { getEditMode } from '~/modules/connection-form/form-mode'

export const UnlockForm = ({ scope }: { scope: 'credentials' | 'details' }) => {
  const { connection, connectionResource } = useConnectionContext()
  const { connectionStringsCollection } = useCollections()
  const router = useRouter()
  const { data: connectionString } = useQuery({
    // WARN(security): The decrypted string holds this device's other secrets, so it leaves the cache with the form.
    gcTime: 0,
    queryFn: ({ signal }) =>
      scope === 'details'
        ? null
        : runtime.runPromise(
            connectionStringsCollection.utils
              .decrypt(connection.id)
              .pipe(Effect.map(Redacted.value)),
            { signal }
          ),
    queryKey: ['connection', connection.id, 'unlock', scope],
  })
  const { mutateAsync } = useMutation({
    meta: { event: `connection_${scope}_saved` },
    mutationFn: async (saved: { connectionString: string }) => {
      // WARN(contract): Keep the row's `updatedAt`: an unlock never touches the synced row.
      const opened = await runtime.runPromise(
        saveConnectionString({
          connectionId: connection.id,
          connectionString: saved.connectionString,
          runsOn: getConnectionRunsOn(connection.id),
          updatedAt: connection.updatedAt,
        })
      )
      toast.success(scope === 'details' ? 'Details saved' : 'Credentials saved')
      if (
        scope === 'details' &&
        opened.resource &&
        opened.resourceId !== connectionResource.id
      ) {
        await router.navigate({
          params: { resourceId: opened.resourceId },
          to: '/connection/$resourceId',
        })
      }
    },
  })

  if (connectionString === undefined) {
    return null
  }

  return (
    <ConnectionPage
      mode={getEditMode(
        connection,
        connectionString,
        connectionStringsCollection.get(connection.id),
        scope
      )}
      onSave={(saved) => mutateAsync(saved)}
    />
  )
}
