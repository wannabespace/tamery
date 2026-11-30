import { useQuery } from '@tanstack/react-query'
import { useSubscription } from 'seitu/react'

import { chatAgentValue } from '../stores'
import { agentsQuery } from './agents'

const NO_AGENTS: never[] = []

export const agentRow = (id: string) => `agent:${id}`

export const usePickedAgent = (offersAgents: boolean) => {
  const { data: agents = NO_AGENTS } = useQuery(agentsQuery)
  const pickedId = useSubscription(chatAgentValue)
  const offered = offersAgents ? agents : NO_AGENTS
  const picked = offered.find(({ id }) => id === pickedId) ?? null
  return { agents: offered, picked, pickedRow: picked && agentRow(picked.id) }
}
