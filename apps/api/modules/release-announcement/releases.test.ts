import { afterEach, expect, test } from 'bun:test'

import {
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
  Logger,
  Queue,
  Redacted,
  References,
} from 'effect'
import { HttpClient, HttpClientResponse } from 'effect/http'
import { Redis } from 'effect/persistence'
import { TestClock } from 'effect/testing'

import { BackgroundWork } from '~/platform/background'
import { ApiConfig } from '~/platform/config'
import { Emails } from '~/platform/emails'
import { GitHub } from '~/platform/github'

import { Releases } from './releases'

const KEY = 'releases:list:v1'
const HOUR = 60 * 60 * 1000

const logged: {
  annotations: Readonly<Record<string, unknown>>
  message: unknown
}[] = []

afterEach(() => {
  logged.length = 0
})

const release = (tagName: string, id: number) => ({
  assets: [
    {
      browser_download_url: `https://github.com/wannabespace/tamery/releases/download/${tagName}/whats-new.png`,
      content_type: 'image/png',
      state: 'uploaded',
    },
  ],
  author: { login: 'tamery' },
  body: 'Adds DuckDB.',
  created_at: '2026-01-01T00:00:00Z',
  draft: false,
  id,
  name: tagName,
  node_id: `rel_${id}`,
  published_at: '2026-01-02T00:00:00Z',
  tag_name: tagName,
})

const listed = (tagName: string, id: number) => ({
  announcement: {
    image: `https://github.com/wannabespace/tamery/releases/download/${tagName}/whats-new.png`,
    summary: 'Adds DuckDB.',
  },
  body: 'Adds DuckDB.',
  createdAt: '2026-01-01T00:00:00Z',
  id,
  name: tagName,
  publishedAt: '2026-01-02T00:00:00Z',
  tagName,
})

const stored = (fetchedAt: number, releases: unknown[], retryAfter?: number) =>
  JSON.stringify({ fetchedAt, releases, retryAfter })

const reply = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, { headers, status })

type Respond = (
  signal: AbortSignal
) => Effect.Effect<Response, never> | Response

const fakes = (options: {
  github: Respond
  redis?: Record<string, string>
  redisHangs?: boolean
}) => {
  const values = new Map(Object.entries(options.redis ?? {}))
  const requests: Headers[] = []
  const signals: AbortSignal[] = []
  const commands: string[] = []
  const writes = Effect.runSync(Queue.unbounded<string>())
  const layer = Layer.mergeAll(
    Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request, _url, signal) => {
        requests.push(new Headers(request.headers))
        signals.push(signal)
        const response = options.github(signal)
        return (
          Effect.isEffect(response) ? response : Effect.succeed(response)
        ).pipe(Effect.map((web) => HttpClientResponse.fromWeb(request, web)))
      })
    ),
    Layer.effect(
      Redis.Redis,
      Redis.make({
        connect: Effect.die('unused'),
        send: <A>(command: string, ...args: readonly string[]) =>
          Effect.suspend(() => {
            commands.push(command)
            if (options.redisHangs) {
              return Effect.never
            }
            if (command === 'GET') {
              return Effect.succeed((values.get(args[0] ?? '') ?? null) as A)
            }
            values.set(args[0] ?? '', args[1] ?? '')
            expect(args.slice(2)).toEqual(['EX', String(7 * 24 * 60 * 60)])
            return Queue.offer(writes, args[1] ?? '').pipe(Effect.as('OK' as A))
          }),
        subscribe: () => Effect.die('unused'),
      })
    )
  )
  return {
    commands,
    layer,
    nextWrite: Queue.take(writes).pipe(
      Effect.map((value) => JSON.parse(value))
    ),
    requests,
    signals,
    values,
  }
}

const run = <A>(
  github: ReturnType<typeof fakes>,
  effect: Effect.Effect<A, unknown, Releases>
) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(
        Releases.layer.pipe(
          Layer.provideMerge(BackgroundWork.layer),
          Layer.provide(
            Layer.mergeAll(
              github.layer,
              Layer.succeed(ApiConfig, {
                ALERTS_EMAIL: 'alerts@tamery.test',
                GITHUB_TOKEN: Redacted.make('unused'),
              } as never),
              Layer.succeed(Emails, {
                send: () => Effect.succeed(true),
              } as never),
              Layer.succeed(GitHub, { rest: { repos: {} } } as never)
            )
          ),
          Layer.provideMerge(
            Layer.mergeAll(
              Logger.layer([
                Logger.make(({ fiber, message }) => {
                  logged.push({
                    annotations: fiber.getRef(References.CurrentLogAnnotations),
                    message,
                  })
                }),
              ]),
              TestClock.layer()
            )
          )
        )
      )
    )
  )

const warnings = (message: string) =>
  logged.filter(
    (entry) => Array.isArray(entry.message) && entry.message[0] === message
  )

test('lists published releases anonymously and stores them in Redis', async () => {
  const fake = fakes({
    github: () =>
      reply([
        { ...release('v1.3.0', 4), draft: true },
        release('cli-v1.0.0', 3),
        { ...release('v1.2.0', 2), body: undefined },
        release('v1.1.0', 1),
      ]),
  })

  const result = await run(
    fake,
    Effect.gen(function* lists() {
      const releases = yield* Releases
      const list = yield* releases.list
      return { list, write: yield* fake.nextWrite }
    })
  )

  const expected = [
    {
      ...listed('v1.2.0', 2),
      announcement: { ...listed('v1.2.0', 2).announcement, summary: null },
      body: undefined,
    },
    listed('v1.1.0', 1),
  ]
  expect(result.list).toEqual(expected)
  expect(result.write).toEqual({ fetchedAt: 0, releases: expected })
  expect(fake.requests).toHaveLength(1)
  expect(fake.requests[0]?.has('authorization')).toBe(false)
  expect(fake.requests[0]?.get('user-agent')).toBe('tamery')
})

test('serves a fresh Redis copy and reads Redis at most once a minute', async () => {
  const fake = fakes({
    github: () => reply([release('v1.3.0', 2)]),
    redis: { [KEY]: stored(0, [listed('v1.2.0', 1)]) },
  })

  const result = await run(
    fake,
    Effect.gen(function* lists() {
      const releases = yield* Releases
      const first = yield* releases.list
      const second = yield* releases.list
      yield* TestClock.adjust('1 minute')
      const third = yield* releases.list
      return { first, second, third }
    })
  )

  expect(result.first).toEqual([listed('v1.2.0', 1)])
  expect(result.second).toEqual(result.first)
  expect(result.third).toEqual(result.first)
  expect(fake.commands).toEqual(['GET', 'GET'])
  expect(fake.requests).toHaveLength(0)
})

test('refreshes a Redis copy older than an hour', async () => {
  const fake = fakes({
    github: () => reply([release('v1.3.0', 2)]),
    redis: { [KEY]: stored(0, [listed('v1.2.0', 1)]) },
  })

  const result = await run(
    fake,
    Effect.gen(function* lists() {
      const releases = yield* Releases
      yield* TestClock.adjust('1 hour')
      const list = yield* releases.list
      return { list, write: yield* fake.nextWrite }
    })
  )

  expect(result.list).toEqual([listed('v1.3.0', 2)])
  expect(result.write).toEqual({
    fetchedAt: HOUR,
    releases: [listed('v1.3.0', 2)],
  })
  expect(fake.requests).toHaveLength(1)
})

test.each([
  ['Retry-After', () => reply({}, 403, { 'retry-after': '7200' }), 3 * HOUR],
  [
    'X-RateLimit-Reset',
    () =>
      reply({}, 429, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String((5 * HOUR) / 1000),
      }),
    5 * HOUR,
  ],
  [
    'a network error',
    () => Effect.die(new Error('network down')),
    HOUR + 15 * 60 * 1000,
  ],
  ['a malformed body', () => reply([{ id: 1 }]), HOUR + 15 * 60 * 1000],
] as const)(
  'a stale copy answers a failed refresh and holds GitHub off until %s',
  async (_, respond, retryAfter) => {
    const fake = fakes({
      github: respond,
      redis: { [KEY]: stored(0, [listed('v1.2.0', 1)]) },
    })

    const result = await run(
      fake,
      Effect.gen(function* lists() {
        const releases = yield* Releases
        yield* TestClock.adjust('1 hour')
        const failed = yield* releases.list
        const write = yield* fake.nextWrite
        yield* TestClock.adjust('1 minute')
        const waiting = yield* releases.list
        return { failed, waiting, write }
      })
    )

    expect(result.failed).toEqual([listed('v1.2.0', 1)])
    expect(result.waiting).toEqual(result.failed)
    expect(result.write).toEqual({
      fetchedAt: 0,
      releases: [listed('v1.2.0', 1)],
      retryAfter,
    })
    expect(fake.requests).toHaveLength(1)
    expect(warnings('GitHub releases unavailable')).toHaveLength(1)
  }
)

test('logs the rate limit headers of a refused refresh', async () => {
  const fake = fakes({
    github: () =>
      reply({}, 403, {
        'retry-after': '60',
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': '1800',
      }),
    redis: { [KEY]: stored(-HOUR, [listed('v1.2.0', 1)]) },
  })

  await run(
    fake,
    Effect.andThen(Releases, (releases) => releases.list)
  )

  expect(warnings('GitHub releases unavailable')[0]?.annotations).toEqual({
    rateLimitRemaining: '0',
    rateLimitReset: '1800',
    retryAfter: '60',
  })
})

test('a cold Redis and a failing GitHub fail the list for a minute', async () => {
  const fake = fakes({ github: () => reply({}, 500) })

  const result = await run(
    fake,
    Effect.gen(function* lists() {
      const releases = yield* Releases
      const first = yield* Effect.exit(releases.list)
      const cached = yield* Effect.exit(releases.list)
      yield* TestClock.adjust('1 minute')
      const retried = yield* Effect.exit(releases.list)
      return { cached, first, retried }
    })
  )

  expect(Exit.isFailure(result.first)).toBe(true)
  expect(Exit.isFailure(result.cached)).toBe(true)
  expect(Exit.isFailure(result.retried)).toBe(true)
  expect(fake.requests).toHaveLength(2)
  expect(fake.values.size).toBe(0)
})

test('a hanging Redis falls through to GitHub', async () => {
  const fake = fakes({
    github: () => reply([release('v1.2.0', 1)]),
    redisHangs: true,
  })

  const list = await run(
    fake,
    Effect.gen(function* lists() {
      const releases = yield* Releases
      const fiber = yield* Effect.forkChild(releases.list)
      yield* TestClock.adjust('500 millis')
      const result = yield* Fiber.join(fiber)
      yield* TestClock.adjust('5 seconds')
      return result
    })
  )

  expect(list).toEqual([listed('v1.2.0', 1)])
  expect(fake.requests).toHaveLength(1)
  expect(warnings('Stored releases unavailable')).toHaveLength(1)
})

test('concurrent lists share one GitHub request', async () => {
  const fake = fakes({
    github: () =>
      Effect.succeed(reply([release('v1.2.0', 1)])).pipe(
        Effect.delay('1 second')
      ),
  })

  const lists = await run(
    fake,
    Effect.gen(function* lists() {
      const releases = yield* Releases
      const fiber = yield* Effect.forkChild(
        Effect.all([releases.list, releases.list], { concurrency: 'unbounded' })
      )
      yield* TestClock.adjust('1 second')
      return yield* Fiber.join(fiber)
    })
  )

  expect(lists).toEqual([[listed('v1.2.0', 1)], [listed('v1.2.0', 1)]])
  expect(fake.requests).toHaveLength(1)
})

test('a caller leaving mid-refresh does not abort the GitHub request', async () => {
  const gate = Effect.runSync(Deferred.make<Response>())
  const fake = fakes({ github: () => Deferred.await(gate) })

  const result = await run(
    fake,
    Effect.gen(function* lists() {
      const releases = yield* Releases
      const fiber = yield* Effect.forkChild(releases.list)
      yield* TestClock.adjust('1 second')
      yield* Fiber.interrupt(fiber)
      yield* Deferred.succeed(gate, reply([release('v1.2.0', 1)]))
      const write = yield* fake.nextWrite
      const list = yield* releases.list
      return { list, write }
    })
  )

  expect(fake.signals[0]?.aborted).toBe(false)
  expect(result.write).toEqual({
    fetchedAt: 0,
    releases: [listed('v1.2.0', 1)],
  })
  expect(result.list).toEqual([listed('v1.2.0', 1)])
})
