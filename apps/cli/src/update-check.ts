import { log } from '@clack/prompts'
import { Context, Effect, Layer, Ref, Result, Schema, SemVer } from 'effect'

import { env } from './env'
import { causedBy, LatestVersionUnknown } from './errors'
import { paint } from './paint'

const STARTUP_TIMEOUT_MS = 3000

/** WARN(security): The version lands in a shell command, so anything but a version is refused. */
const version = Schema.String.check(
  Schema.makeFilter((value: string) => Result.isSuccess(SemVer.parse(value)), {
    expected: 'a semantic version',
  })
)

const decodeDistTags = Schema.decodeUnknownEffect(
  Schema.Struct({ latest: version, next: Schema.optionalKey(version) })
)

const isNewer = (latest: string) => Bun.semver.order(latest, env.VERSION) === 1

const fetchLatest = Effect.fn(function* fetchLatest(
  timeoutMs: number = STARTUP_TIMEOUT_MS
) {
  const response = yield* Effect.tryPromise({
    catch: causedBy(LatestVersionUnknown),
    try: () =>
      fetch('https://registry.npmjs.org/-/package/tamery/dist-tags', {
        signal: AbortSignal.timeout(timeoutMs),
      }),
  })
  if (!response.ok) {
    return yield* new LatestVersionUnknown({
      message: `The npm registry answered ${response.status}.`,
    })
  }
  const body = yield* Effect.tryPromise({
    catch: causedBy(LatestVersionUnknown),
    try: () => response.json(),
  })
  const tags = yield* decodeDistTags(body).pipe(
    Effect.mapError(causedBy(LatestVersionUnknown))
  )
  return tags.next &&
    env.VERSION.includes('-') &&
    Bun.semver.order(tags.next, tags.latest) === 1
    ? tags.next
    : tags.latest
})

const make = Effect.gen(function* makeUpdates() {
  const latest = yield* Ref.make<string | null>(null)
  return {
    check: Effect.gen(function* check() {
      const fetched = yield* Effect.result(fetchLatest())
      if (Result.isSuccess(fetched) && isNewer(fetched.success)) {
        yield* Ref.set(latest, fetched.success)
        log.warn(
          `Update available: ${fetched.success}\n${paint.dim('Run')} ${paint.accent('tamery update')}`
        )
      }
    }),
    fetchLatest,
    isNewer,
    latest: Ref.get(latest),
  }
})

export class Updates extends Context.Service<
  Updates,
  Effect.Success<typeof make>
>()('cli/Updates') {
  static readonly layer = Layer.effect(this, make)
}
