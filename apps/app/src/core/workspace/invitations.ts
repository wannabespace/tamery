import { useQuery } from '@tanstack/react-query'
import { createStore } from 'seitu'

import { orpc } from '~/lib/orpc'

export const openedInvitationId = createStore<string | null>(null)

export const useInvitations = () => {
  const { data = [] } = useQuery(orpc.workspaces.invitations.queryOptions())

  return data
}
