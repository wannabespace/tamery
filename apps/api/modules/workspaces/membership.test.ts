import { expect, mock, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'

const left = Promise.withResolvers<boolean>()
mock.module('~/auth/auth', () => ({
  auth: { api: { leaveOrganization: () => left.promise } },
}))

const { workspacesHandlers } = await import('./handlers')
const { Connections } = await import('~/modules/connections')
const { BackgroundWork } = await import('~/platform/background')
const { Db } = await import('~/platform/db')
const { Publisher } = await import('~/platform/publisher')
const { CurrentSession, RequestInfo } =
  await import('@tamery/api-contract/context')
const { WorkspacesRpcs } = await import('@tamery/api-contract/workspaces')
const { Workspaces } = await import('./workspaces')

test('a membership change cancelled before it lands still syncs the member once it does', async () => {
  const revokeNonEditorShares = mock(() => Effect.void)
  const runtime = ManagedRuntime.make(
    workspacesHandlers.pipe(
      Layer.provideMerge(BackgroundWork.layer),
      Layer.provide(
        Layer.mergeAll(
          Layer.succeed(Connections, { publish: () => Effect.void } as never),
          Layer.succeed(Db, {} as never),
          Layer.succeed(Publisher, (() => ({
            publish: () => Effect.void,
          })) as never),
          Layer.succeed(Workspaces, {
            memberIds: () => Effect.succeed([]),
            revokeNonEditorShares,
            rows: () => Effect.succeed([]),
          } as never)
        )
      )
    )
  )
  const leave = await runtime.runPromise(
    WorkspacesRpcs.accessHandler('LeaveWorkspace')
  )
  const controller = new AbortController()
  const call = runtime.runPromise(
    leave({ workspaceId: 'workspace' }, {} as never).pipe(
      Effect.provideService(CurrentSession, { user: { id: 'user' } } as never),
      Effect.provideService(RequestInfo, { headers: new Headers() } as never)
    ),
    { signal: controller.signal }
  )
  controller.abort()

  await expect(call).rejects.toBeDefined()
  left.resolve(true)
  await runtime.dispose()
  expect(revokeNonEditorShares).toHaveBeenCalledWith('workspace')
})
