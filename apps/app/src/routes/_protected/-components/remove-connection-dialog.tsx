import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
import { eq, queryOnce } from '@tanstack/react-db'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useImperativeHandle, useState } from 'react'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { mutateOffline, useCollections } from '~/core/collections'
import { lastOpenedResourcesStorageValue } from '~/core/connection/last-opened-resources'
import type { Connection } from '~/core/connection/sync'

interface RemoveConnectionDialogProps {
  ref?: React.RefObject<{
    remove: (connection: Connection) => void
  } | null>
}

export const RemoveConnectionDialog = ({
  ref,
}: RemoveConnectionDialogProps) => {
  const collections = useCollections()
  const navigate = useNavigate()
  const { resourceId } = useParams({ strict: false })
  const [open, setOpen] = useState(false)
  const [connection, setConnection] = useState<Connection | null>(null)

  useImperativeHandle(
    ref,
    () => ({
      remove: (connectionToRemove: Connection) => {
        setConnection(connectionToRemove)
        setOpen(true)
      },
    }),
    []
  )

  const remove = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!connection) {
      return
    }

    e.preventDefault()

    const { connectionsCollection, connectionsResourcesCollection } =
      collections
    const allConnectionsResources = await queryOnce((q) =>
      q
        .from({ connectionsResources: connectionsResourcesCollection })
        .select(({ connectionsResources }) => ({
          id: connectionsResources.id,
        }))
        .where(({ connectionsResources }) =>
          eq(connectionsResources.connectionId, connection.id)
        )
    )
    const resourcesIds = allConnectionsResources.map(({ id }) => id)

    lastOpenedResourcesStorageValue.set((prev) =>
      prev.filter((resource) => !resourcesIds.includes(resource))
    )

    if (resourceId && resourcesIds.includes(resourceId)) {
      await navigate({ to: '/' })
    }

    mutateOffline(() => connectionsCollection.delete(connection.id))

    const idsToRemove = [...resourcesIds, connection.id]

    for (const key of Object.keys(localStorage)) {
      if (idsToRemove.some((id) => key.includes(id))) {
        localStorage.removeItem(key)
      }
    }

    posthog.capture('connection_removed')
    toast.success('Connection removed successfully')
    setOpen(false)
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove Connection</AlertDialogTitle>
          <AlertDialogDescription>
            <span data-mask className="font-semibold">
              {connection?.name}
            </span>{' '}
            and all its data are removed. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="outline">Cancel</AlertDialogCancel>
          <AlertDialogCancel variant="destructive" onClick={remove}>
            Remove
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
