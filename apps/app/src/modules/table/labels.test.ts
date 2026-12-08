import { expect, mock, test } from 'bun:test'

import { CancelledError } from '@tanstack/react-query'
import { Effect, Layer, ManagedRuntime } from 'effect'

import type { ConnectionResource } from '~/core/connection/sync'

const started = Promise.withResolvers<undefined>()
const interrupted = Promise.withResolvers<undefined>()

mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: () => {} },
}))
mock.module('~/core/runtime/runtime', () => ({
  runtime: ManagedRuntime.make(Layer.empty),
}))
mock.module('~/core/queries/constraints/list', () => ({
  resourceConstraintsQueryOptions: () => ({
    queryFn: () => [
      {
        column: 'user_id',
        foreignColumn: 'id',
        foreignSchema: 'public',
        foreignTable: 'users',
        schema: 'public',
        table: 'orders',
        type: 'foreignKey',
      },
    ],
    queryKey: ['constraints'],
  }),
}))
mock.module('~/core/queries/tables/columns', () => ({
  resourceTableColumnsQueryOptions: () => ({
    queryFn: () => [
      { id: 'id', type: 'integer' },
      { id: 'name', type: 'text' },
    ],
    queryKey: ['columns'],
  }),
}))
mock.module('~/core/queries/rows/list', () => ({
  resourceRowsQuery: () => ({
    runOn: () =>
      Effect.suspend(() => {
        started.resolve(undefined)
        return Effect.never
      }).pipe(
        Effect.onInterrupt(() =>
          Effect.sync(() => interrupted.resolve(undefined))
        )
      ),
  }),
  resourceRowsQueryKey: () => ['rows'],
}))

const { queryClient } = await import('~/core/api/query-client')
const { prefetchReferenceLabels } = await import('./labels')

test('a cancelled label lookup stops its query', async () => {
  const prefetch = prefetchReferenceLabels({
    connectionResource: {} as ConnectionResource,
    hidden: [],
    rows: [{ user_id: 1 }],
    schema: 'public',
    stored: {},
    table: 'orders',
  })
  await started.promise
  await queryClient.cancelQueries({ queryKey: ['rows'] })
  await expect(prefetch).rejects.toBeInstanceOf(CancelledError)
  await interrupted.promise
})
