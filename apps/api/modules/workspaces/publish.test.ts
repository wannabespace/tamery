import { expect, test } from 'bun:test'
import process from 'node:process'

import { Effect, Layer, Logger, ManagedRuntime } from 'effect'

import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'

import { EncryptionKeys } from './encryption-keys'
import { Workspaces } from './workspaces'

test('a rejected publish is logged in the background, never thrown', async () => {
  const logged: unknown[] = []
  const unhandled: unknown[] = []
  const onUnhandled = (reason: unknown) => unhandled.push(reason)
  process.on('unhandledRejection', onUnhandled)
  const runtime = ManagedRuntime.make(
    Workspaces.layer.pipe(
      Layer.provide(
        Layer.mergeAll(
          BackgroundWork.layer.pipe(
            Layer.provide(
              Logger.layer([Logger.make(({ message }) => logged.push(message))])
            )
          ),
          Layer.succeed(Db, {
            select: () => ({
              from: () => ({
                where: () => Effect.succeed([{ userId: 'user' }]),
              }),
            }),
          } as never),
          Layer.succeed(EncryptionKeys, {} as never)
        )
      )
    )
  )
  const publisher = {
    publish: () => Promise.reject(new TypeError('redis down')),
  }

  await runtime.runPromise(
    Effect.andThen(Workspaces, (workspaces) =>
      workspaces.publish(publisher as never, 'workspace', { value: 'row' })
    )
  )
  await runtime.dispose()
  process.off('unhandledRejection', onUnhandled)

  expect(logged).toEqual([['background work failed', { type: 'UnknownError' }]])
  expect(unhandled).toEqual([])
})
