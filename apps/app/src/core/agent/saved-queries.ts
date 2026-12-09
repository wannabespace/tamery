import { matchesSearch } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { getCollections } from '~/core/collections'

import type { AgentTarget } from './target'
import { resolveResource } from './target'

const SAVED_QUERIES_LIMIT = 20

export const searchSavedQueries = Effect.fn(function* searchSavedQueries({
  query,
  ...target
}: AgentTarget & { query: string }) {
  const { resource } = yield* resolveResource(target)
  const terms = query.split(/\s+/u)
  const found = getCollections()
    .queriesCollection.toArray.filter(
      (saved) =>
        saved.connectionResourceId === resource.id &&
        terms.every((term) => matchesSearch(term, saved.name, saved.query))
    )
    .toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
  return {
    queries: found
      .slice(0, SAVED_QUERIES_LIMIT)
      .map(({ name, query: sql, updatedAt }) => ({ name, sql, updatedAt })),
    truncated: found.length > SAVED_QUERIES_LIMIT,
  }
})
