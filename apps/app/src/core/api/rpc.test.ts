import { expect, mock, test } from 'bun:test'

const handleError = mock((_error: unknown, _silent?: boolean) => null)
mock.module('~/utils/error', () => ({ handleError }))
mock.module('../analytics/posthog', () => ({
  posthog: { capture: () => null },
}))
mock.module('./api', () => ({ ApiClient: null }))
mock.module('../runtime/runtime', () => ({ runtime: null }))
mock.module('./rpc-query', () => ({ rpcQueryUtils: () => ({}) }))

const { API_QUERY_KEY, queryClient } = await import('./query-client')
await import('./rpc')

test('a mutation with its own onError still reaches the global handler, silently', async () => {
  const error = new Error('Session expired')
  const mutation = queryClient.getMutationCache().build(queryClient, {
    mutationFn: () => Promise.reject(error),
    mutationKey: [API_QUERY_KEY, 'contactSupport'],
    onError: () => null,
  })

  await mutation.execute(undefined).catch(() => null)
  expect(handleError).toHaveBeenCalledWith(error, true)
})
