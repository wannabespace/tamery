import { afterEach, expect, test } from 'bun:test'

import { Deferred, Effect, Layer, Logger, Redacted, References } from 'effect'
import { TestClock } from 'effect/testing'

import { ApiConfig } from '~/platform/config'
import { Emails } from '~/platform/emails'
import { GitHub } from '~/platform/github'

import { Releases } from './releases'

const originalFetch = globalThis.fetch
const logged: {
  annotations: Readonly<Record<string, unknown>>
  message: unknown
}[] = []

const calls: { headers: Headers; url: string }[] = []

const dependencies = Layer.mergeAll(
  Layer.succeed(ApiConfig, {
    ALERTS_EMAIL: 'alerts@tamery.test',
    GITHUB_TOKEN: Redacted.make('unused'),
  } as never),
  Layer.succeed(Emails, { send: () => Effect.succeed(true) } as never),
  Layer.succeed(GitHub, { rest: { repos: {} } } as never)
)

const run = <A>(effect: Effect.Effect<A, unknown, Releases>) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(
        Releases.layer.pipe(
          Layer.provide(dependencies),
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

const jsonResponse = (body: unknown, status = 200, etag = 'W/"one"') =>
  new Response(status === 304 ? null : JSON.stringify(body), {
    headers: { etag },
    status,
  })

const installFetch = (
  respond: (call: {
    headers: Headers
    url: string
  }) => Response | Promise<Response>
) => {
  globalThis.fetch = Object.assign(
    (input: RequestInfo | URL, init?: RequestInit) => {
      const call = {
        headers: new Headers(init?.headers),
        url: input instanceof URL ? input.href : String(input),
      }
      calls.push(call)
      return Promise.resolve(respond(call))
    },
    { preconnect: originalFetch.preconnect }
  )
}

const warnings = () =>
  logged.filter(
    (entry) =>
      Array.isArray(entry.message) &&
      entry.message[0] === 'GitHub releases unavailable'
  )

afterEach(() => {
  globalThis.fetch = originalFetch
  calls.length = 0
  logged.length = 0
})

test('lists public releases without a token', async () => {
  installFetch(() =>
    jsonResponse([
      release('v1.2.0', 1),
      {
        ...release('v1.0.0', 2),
        assets: [],
        body: null,
        name: null,
        published_at: null,
      },
      { ...release('v9.0.0', 3), draft: true },
      release('cli-v1.0.0', 4),
    ])
  )

  const list = await run(Effect.andThen(Releases, (releases) => releases.list))

  expect(list).toEqual([
    listed('v1.2.0', 1),
    {
      announcement: null,
      body: null,
      createdAt: '2026-01-01T00:00:00Z',
      id: 2,
      name: null,
      publishedAt: null,
      tagName: 'v1.0.0',
    },
  ])
  expect(calls).toHaveLength(1)
  expect(calls[0]?.url).toBe(
    'https://api.github.com/repos/wannabespace/tamery/releases?per_page=100'
  )
  expect(calls[0]?.headers.get('authorization')).toBeNull()
  expect(calls[0]?.headers.get('accept')).toBe('application/vnd.github+json')
  expect(calls[0]?.headers.get('user-agent')).toBe('tamery')
  expect(calls[0]?.headers.get('if-none-match')).toBeNull()
  expect(warnings()).toEqual([])
})

test('reuses the list for 15 minutes, then revalidates with the etag', async () => {
  const bodies = [
    jsonResponse([release('v1.2.0', 1)]),
    jsonResponse(null, 304),
    jsonResponse([release('v1.3.0', 5)], 200, 'W/"two"'),
  ]
  installFetch((call) => {
    const next = bodies.shift()
    if (!next) {
      throw new Error(`unexpected GitHub request ${call.url}`)
    }
    return next
  })

  const result = await run(
    Effect.gen(function* lists() {
      const releases = yield* Releases
      const first = yield* releases.list
      const cached = yield* releases.list
      yield* TestClock.adjust('14 minutes')
      const within = yield* releases.list
      yield* TestClock.adjust('1 minute')
      const revalidated = yield* releases.list
      yield* TestClock.adjust('15 minutes')
      const refreshed = yield* releases.list
      return { cached, first, refreshed, revalidated, within }
    })
  )

  expect(result.first).toEqual([listed('v1.2.0', 1)])
  expect(result.cached).toEqual(result.first)
  expect(result.within).toEqual(result.first)
  expect(result.revalidated).toEqual(result.first)
  expect(result.refreshed).toEqual([listed('v1.3.0', 5)])
  expect(calls).toHaveLength(3)
  expect(calls[1]?.headers.get('if-none-match')).toBe('W/"one"')
  expect(calls[2]?.headers.get('if-none-match')).toBe('W/"one"')
  expect(warnings()).toEqual([])
})

test('serves the last list when GitHub fails, or an empty list with nothing cached', async () => {
  const bodies = [
    jsonResponse([release('v1.2.0', 1)]),
    jsonResponse({ message: 'rate limit exceeded' }, 403),
  ]
  installFetch(() => {
    const next = bodies.shift()
    if (!next) {
      return Promise.reject(new Error('network down'))
    }
    return next
  })

  const result = await run(
    Effect.gen(function* lists() {
      const releases = yield* Releases
      const first = yield* releases.list
      yield* TestClock.adjust('15 minutes')
      const failed = yield* releases.list
      const cachedFailure = yield* releases.list
      yield* TestClock.adjust('15 minutes')
      const again = yield* releases.list
      return { again, cachedFailure, failed, first }
    })
  )

  expect(result.first).toEqual([listed('v1.2.0', 1)])
  expect(result.failed).toEqual(result.first)
  expect(result.cachedFailure).toEqual(result.first)
  expect(result.again).toEqual(result.first)
  expect(calls).toHaveLength(3)
  expect(calls[1]?.headers.get('if-none-match')).toBe('W/"one"')
  expect(calls[2]?.headers.get('if-none-match')).toBe('W/"one"')
  expect(warnings().map((entry) => entry.annotations)).toEqual([
    { reason: 'GitHub releases responded 403' },
    { reason: 'network down' },
  ])
})

test.each([
  [
    'a network error',
    () => Promise.reject(new Error('network down')),
    'network down',
  ],
  [
    'an HTTP error',
    () => jsonResponse({ message: 'rate limit exceeded' }, 429),
    'GitHub releases responded 429',
  ],
  [
    'a body that is not a release list',
    () => jsonResponse([{ id: 1 }]),
    'Missing key',
  ],
])('a cold cache answers nothing on %s', async (_, respond, reason) => {
  installFetch(() => respond())

  const list = await run(Effect.andThen(Releases, (releases) => releases.list))

  expect(list).toEqual([])
  expect(warnings()).toHaveLength(1)
  expect(String(warnings()[0]?.annotations.reason)).toContain(reason)
})

test('concurrent lists share one GitHub request', async () => {
  const started = await Effect.runPromise(Deferred.make<boolean>())
  const gate = await Effect.runPromise(Deferred.make<Response>())
  globalThis.fetch = Object.assign(
    () => {
      calls.push({ headers: new Headers(), url: '' })
      void Effect.runPromise(
        Deferred.succeed(started, true).pipe(Effect.ignore)
      )
      return Effect.runPromise(Deferred.await(gate))
    },
    { preconnect: originalFetch.preconnect }
  )

  const pendingLists = run(
    Effect.gen(function* lists() {
      const releases = yield* Releases
      return yield* Effect.all([releases.list, releases.list], {
        concurrency: 'unbounded',
      })
    })
  )
  await Effect.runPromise(Deferred.await(started))
  await Bun.sleep(10)
  expect(calls).toHaveLength(1)
  await Effect.runPromise(
    Deferred.succeed(gate, jsonResponse([release('v1.2.0', 1)]))
  )
  const [first, second] = await pendingLists
  expect(first).toEqual([listed('v1.2.0', 1)])
  expect(second).toEqual(first)
  expect(calls).toHaveLength(1)
})
