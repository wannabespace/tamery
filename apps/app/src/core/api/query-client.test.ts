import { expect, mock, test } from 'bun:test'

const captureException = mock((_error: unknown) => null)
mock.module('../analytics/posthog', () => ({
  posthog: { capture: () => null, captureException },
}))

const { queryClient } = await import('./query-client')

test('a throwing properties callback does not fail a successful mutation', async () => {
  const thrown = new Error('properties failed')
  const mutation = queryClient.getMutationCache().build(queryClient, {
    meta: {
      event: 'thing_saved',
      properties: () => {
        throw thrown
      },
    },
    mutationFn: () => Promise.resolve('saved'),
  })

  expect(await mutation.execute(undefined)).toBe('saved')
  expect(captureException).toHaveBeenCalledWith(thrown)
})
