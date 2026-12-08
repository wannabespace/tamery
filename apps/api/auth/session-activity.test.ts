import { expect, test } from 'bun:test'

import { NodeRedis } from '@effect/platform-node'
import { Layer, ManagedRuntime } from 'effect'

import { SessionActivity } from './session-activity'

test('activity reads only a stored finite time and an address or null', async () => {
  const stored = [
    '{"at":1733400000000,"ip":"1.2.3.4"}',
    '{"at":1.5,"ip":null,"extra":1}',
    null,
    '{',
    '{"at":1e400,"ip":null}',
    '{"at":"1","ip":null}',
    '{"at":1}',
  ]
  const runtime = ManagedRuntime.make(
    SessionActivity.layer.pipe(
      Layer.provide(
        Layer.succeed(NodeRedis.NodeRedis, {
          client: { mGet: () => Promise.resolve(stored) },
        } as never)
      )
    )
  )
  const activity = await runtime.runPromise(SessionActivity)
  expect(await activity.read(stored.map(String))).toStrictEqual([
    { at: new Date(1_733_400_000_000), ip: '1.2.3.4' },
    { at: new Date(1.5), ip: null },
    null,
    null,
    null,
    null,
    null,
  ])
})
