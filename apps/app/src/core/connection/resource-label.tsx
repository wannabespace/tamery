import { Skeleton } from '@tamery/ui/components/skeleton'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { connectionCurrentDatabaseQueryOptions } from '~/core/queries/connection/current-database'

import { useFetchingConfig } from './fetching'
import type { Connection } from './sync'

export const ResourceLabel = ({
  connection,
  name,
  prefix,
}: {
  connection: Connection
  name: string | null
  prefix?: ReactNode
}) => {
  const { canSend } = useFetchingConfig(connection)
  const { data, isPending } = useQuery({
    ...connectionCurrentDatabaseQueryOptions(connection),
    enabled: canSend && !name,
  })
  const serverDatabase = data === null ? 'No database' : data
  const label =
    name ||
    (canSend && isPending ? (
      <Skeleton className="inline-block h-3 w-16 align-middle" />
    ) : (
      serverDatabase
    ))

  return label ? (
    <>
      {prefix}
      {label}
    </>
  ) : null
}
