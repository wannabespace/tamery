import type { ChatModelTier } from '@tamery/ai/models/settings'
import { useQuery } from '@tanstack/react-query'
import { Effect } from 'effect'

import { orpc } from '~/lib/orpc'

import { agentsQuery } from '../agent/agents'
import {
  chatModelOptionsValue,
  chatModelValue,
  recentChatModelsValue,
} from '../stores'

// WARN(contract): Never `staleTime: Infinity`: a series moves to a new version on the server, so focus and every answer refetch the names and prices shown.
export const chatModelsQuery = (agentIds: string[]) =>
  orpc.ai.models.queryOptions({ input: { agentIds }, staleTime: 60_000 })

export const useChatModels = () => {
  const { data: agents = [] } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron,
  })
  return useQuery(chatModelsQuery(agents.map(({ id }) => id)))
}

interface CatalogRow {
  id: string
  series: string
}

const seriesOf = (models: readonly CatalogRow[], value: string) =>
  models.find(({ id, series }) => value === id || value === series)?.series

/** WARN(contract): Saved picks may hold model ids; one no series matches stays, so the menu reads Model unavailable instead of turning to Auto. */
export const migrateStoredPicks = (models: readonly CatalogRow[]) =>
  Effect.sync(() => {
    chatModelValue.set((pick) => seriesOf(models, pick) ?? pick)
    recentChatModelsValue.set((recent) => [
      ...new Set(recent.flatMap((value) => seriesOf(models, value) ?? [])),
    ])
    chatModelOptionsValue.set((all) =>
      Object.fromEntries(
        Object.entries(all).flatMap(([value, options]) => {
          const series = seriesOf(models, value)
          return series ? [[series, options]] : []
        })
      )
    )
  })

const TIERS: ChatModelTier[] = ['flagship', 'balanced', 'fast']

export const byCapability = <
  T extends { capability: number | null; tier: ChatModelTier },
>(
  models: readonly T[]
) =>
  models.toSorted(
    (a, b) =>
      (b.capability ?? -Infinity) - (a.capability ?? -Infinity) ||
      TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier)
  )
