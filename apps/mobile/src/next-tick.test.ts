import { afterEach, expect, test } from 'bun:test'
import { once } from 'node:events'

import { Readable } from 'stream-browserify'

import { nextTick } from './next-tick'

const nodeNextTick = process.nextTick

afterEach(() => {
  process.nextTick = nodeNextTick
})

test('a deferred task gets its arguments', async () => {
  const { promise, resolve } = Promise.withResolvers<unknown[]>()
  nextTick((a: number, b: string) => resolve([a, b]), 1, 'two')
  expect(await promise).toEqual([1, 'two'])
})

test("the phone's `stream` (stream-browserify) reads data through the polyfilled nextTick", async () => {
  process.nextTick = nextTick as typeof process.nextTick
  const stream = new Readable({ read: () => null })
  const chunks: string[] = []
  stream.on('data', (chunk: Buffer) => chunks.push(String(chunk)))
  stream.push('hello')
  stream.push(null)
  await once(stream, 'end')
  expect(chunks).toEqual(['hello'])
})
