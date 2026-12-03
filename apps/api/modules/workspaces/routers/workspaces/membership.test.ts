import '@orpc/effect/extensions/effect'
import { expect, mock, test } from 'bun:test'

import { os } from '@orpc/server'
import { Effect, Layer, ManagedRuntime } from 'effect'

mock.module('~/orpc', () => ({
  authMiddleware: os.middleware(({ next }) => next()),
  orpc: os,
}))

const { Connections } = await import('~/modules/connections')
const { BackgroundWork } = await import('~/platform/background')
const { LegacyPublisher: Publisher } =
  await import('~/platform/legacy-publisher')
const { Workspaces } = await import('../../workspaces')
const { changeMembership } = await import('./membership')

test('a membership change cancelled before it lands still syncs the member once it does', async () => {
  const revokeNonEditorShares = mock(() => Effect.void)
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      BackgroundWork.layer,
      Layer.succeed(Connections, { publish: () => Effect.void } as never),
      Layer.succeed(Publisher, (() => ({
        publish: () => Promise.resolve(),
      })) as never),
      Layer.succeed(Workspaces, {
        publishToUsers: () => Effect.void,
        revokeNonEditorShares,
        rows: () => Effect.succeed([]),
      } as never)
    )
  )
  const change = Promise.withResolvers<boolean>()
  const controller = new AbortController()
  const call = runtime.runPromise(
    changeMembership(
      () => change.promise,
      () => ['user', 'workspace']
    ),
    { signal: controller.signal }
  )
  controller.abort()

  await expect(call).rejects.toBeDefined()
  change.resolve(true)
  await runtime.dispose()
  expect(revokeNonEditorShares).toHaveBeenCalledWith('workspace')
})
