import { useQuery } from '@tanstack/react-query'
import { createStore } from 'seitu'

import { rpc } from '~/core/api/rpc'

export const openedInvitationId = createStore<string | null>(null)

export const useInvitations = () => {
  const { data = [] } = useQuery(rpc.ListWorkspaceInvitations.queryOptions())

  return data
}
