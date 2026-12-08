import { describeConnectionString } from '@tamery/connection/utils'
import { title } from '@tamery/shared/format/title'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { getCollections } from '~/core/collections'
import { canQueryConnection } from '~/core/connection/fetching'
import { createConnection } from '~/core/connection/save'
import { runtime } from '~/core/runtime/runtime'
import { useActiveWorkspace } from '~/core/workspace/hooks'
import { workspaceSelection } from '~/core/workspace/utils'
import { ConnectionPage } from '~/modules/connection-form/components/connection-page'

const CreateConnectionPage = () => {
  const { data: activeWorkspace, workspaces } = useActiveWorkspace()
  const router = useRouter()

  return (
    <ConnectionPage
      mode={{ kind: 'create' }}
      onSave={async (connection, { origin, syncType, testFailed }) => {
        const workspace = workspaceSelection.target(workspaces)
        if (!workspace) {
          throw new Error('Workspace is still loading. Please try again.')
        }

        const { id, resourceId } = await runtime.runPromise(
          createConnection({
            ...connection,
            syncType,
            workspaceId: workspace.id,
          })
        )
        workspaceSelection.set(workspace.id)
        const saved = getCollections().connectionsCollection.get(id)

        await (!testFailed && saved && canQueryConnection(saved)
          ? router.navigate({
              params: { resourceId },
              to: '/connection/$resourceId',
            })
          : router.navigate({ to: '/' }))
        posthog.capture('connection_created', {
          origin: origin ?? 'form',
          ssh: describeConnectionString(connection.connectionString).usesSsh,
          syncType,
          type: connection.type,
        })
        toast.success(
          workspace.id === activeWorkspace?.id
            ? 'Connection created'
            : `Connection created in ${workspace.name}, since you can only view ${activeWorkspace?.name}`
        )
      }}
    />
  )
}

export const Route = createFileRoute('/_protected/create/')({
  component: CreateConnectionPage,
  head: () => ({
    meta: [{ title: title('New connection') }],
  }),
})
