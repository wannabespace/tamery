import { expect, spyOn, test } from 'bun:test'

import { Effect, Exit, Scope } from 'effect'

import { RunningQueries } from '../../queries/cancellation'
import { makeClients } from './client'
import { runQuery } from './run'

const jsonRow = (values: unknown[]) => ({
  json: <T>() => values as T,
  text: JSON.stringify(values),
})

test('a non-finite float reads apart from NULL', async () => {
  const connectionString = 'http://u:p@run.example.com/'
  const { client, queries, scope } = await Effect.runPromise(
    Effect.gen(function* harness() {
      const clientScope = yield* Scope.make()
      const getClient = yield* makeClients.pipe(Scope.provide(clientScope))
      return {
        client: yield* getClient(connectionString).pipe(
          Scope.provide(clientScope)
        ),
        queries: yield* RunningQueries.pipe(
          Effect.provide(RunningQueries.layer)
        ),
        scope: clientScope,
      }
    })
  )
  const query = spyOn(client, 'query').mockImplementation(((params: {
    clickhouse_settings: Record<string, unknown>
  }) => {
    const infinity = params.clickhouse_settings
      .output_format_json_quote_denormals
      ? 'inf'
      : null
    return Promise.resolve({
      async *stream() {
        yield [
          jsonRow(['ratio']),
          jsonRow(['Nullable(Float32)']),
          jsonRow([infinity]),
          jsonRow([null]),
        ]
      },
    })
  }) as unknown as typeof client.query)
  try {
    const { result } = await Effect.runPromise(
      runQuery(queries, client, {
        connectionString,
        query: 'SELECT ratio FROM events',
      })
    )
    expect(result[0]?.rows).toEqual([['inf'], [null]])
  } finally {
    query.mockRestore()
    await Effect.runPromise(Scope.close(scope, Exit.void))
  }
})
