import { generateReleaseNotes } from '@tamery/ai/server/features'
import { ListReleases } from '@tamery/api-contract/release-announcement/list-releases'
import { GITHUB_REPO_NAME, GITHUB_REPO_OWNER } from '@tamery/shared/constants'
import { Cause, Clock, Context, Effect, Layer, Option, Schema } from 'effect'
import {
  Headers,
  HttpClient,
  HttpClientError,
  HttpClientRequest,
  HttpIncomingMessage,
} from 'effect/http'
import { Redis } from 'effect/persistence'

import { BackgroundWork } from '~/platform/background'
import { ApiConfig } from '~/platform/config'
import { Emails } from '~/platform/emails'
import { GitHub } from '~/platform/github'

import { releaseAnnouncement } from './release-announcement'

const repo = { owner: GITHUB_REPO_OWNER, repo: GITHUB_REPO_NAME }

const releasesUrl = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases?per_page=100`

const STORED_KEY = 'releases:list:v1'
const STORED_FOR_SECONDS = 7 * 24 * 60 * 60
const FRESH_FOR_MS = 60 * 60 * 1000
const BACKOFF_MS = 15 * 60 * 1000

const gitHubRelease = Schema.Struct({
  assets: Schema.Array(
    Schema.Struct({
      browser_download_url: Schema.String,
      content_type: Schema.String,
    })
  ),
  body: Schema.optional(Schema.NullOr(Schema.String)),
  created_at: Schema.String,
  draft: Schema.Boolean,
  id: Schema.Number,
  name: Schema.NullOr(Schema.String),
  published_at: Schema.NullOr(Schema.String),
  tag_name: Schema.String,
})

const StoredReleases = Schema.fromJsonString(
  Schema.Struct({
    fetchedAt: Schema.Number,
    releases: ListReleases.successSchema,
    retryAfter: Schema.optional(Schema.Number),
  })
)
const decodeStored = Schema.decodeUnknownEffect(StoredReleases)
const encodeStored = Schema.encodeEffect(StoredReleases)

const publishedReleases = (releases: readonly (typeof gitHubRelease.Type)[]) =>
  releases
    .filter(
      (release) => !release.draft && !release.tag_name.startsWith('cli-v')
    )
    .map((release) => ({
      announcement: releaseAnnouncement(release),
      body: release.body,
      createdAt: release.created_at,
      id: release.id,
      name: release.name,
      publishedAt: release.published_at,
      tagName: release.tag_name,
    }))

const failedResponseHeaders = (cause: Cause.Cause<unknown>) => {
  const error = Cause.findErrorOption(cause)
  return Option.isSome(error) &&
    HttpClientError.isHttpClientError(error.value) &&
    error.value.response
    ? error.value.response.headers
    : Headers.empty
}

const retryAt = (now: number, headers: Headers.Headers) => {
  const retryAfterSeconds = Number(headers['retry-after'])
  if (retryAfterSeconds > 0) {
    return now + retryAfterSeconds * 1000
  }
  const resetSeconds = Number(headers['x-ratelimit-reset'])
  if (headers['x-ratelimit-remaining'] === '0' && resetSeconds > 0) {
    return resetSeconds * 1000
  }
  return now + BACKOFF_MS
}

const make = Effect.gen(function* makeReleases() {
  const emails = yield* Emails
  const config = yield* ApiConfig
  const github = yield* GitHub
  const background = yield* BackgroundWork
  const redis = yield* Redis.Redis
  const client = (yield* HttpClient.HttpClient).pipe(
    HttpClient.mapRequest(
      HttpClientRequest.setHeaders({
        Accept: 'application/vnd.github+json',
        'User-Agent': 'tamery',
        'X-GitHub-Api-Version': '2022-11-28',
      })
    ),
    HttpClient.filterStatusOk
  )

  const fetchReleases = client
    .get(releasesUrl)
    .pipe(
      Effect.flatMap(
        HttpIncomingMessage.schemaBodyJson(Schema.Array(gitHubRelease))
      ),
      Effect.map(publishedReleases),
      Effect.timeout('10 seconds')
    )

  // WARN(race): A Redis outage queues commands, so an awaited one hangs: reads time out into a miss and writes never block the answer.
  const readStored = redis.send<string | null>('GET', STORED_KEY).pipe(
    Effect.flatMap((value) =>
      value === null
        ? Effect.succeedNone
        : decodeStored(value).pipe(Effect.map(Option.some))
    ),
    Effect.timeout('500 millis'),
    Effect.catchCause((cause) =>
      Effect.logWarning('Stored releases unavailable', cause).pipe(
        Effect.as(Option.none())
      )
    )
  )

  const store = (stored: typeof StoredReleases.Type) =>
    background.fork(
      encodeStored(stored).pipe(
        Effect.flatMap((value) =>
          redis.send('SET', STORED_KEY, value, 'EX', String(STORED_FOR_SECONDS))
        ),
        Effect.timeout('5 seconds')
      )
    )

  const refresh = Effect.fn(function* refresh(
    stored: Option.Option<typeof StoredReleases.Type>,
    now: number
  ) {
    return yield* fetchReleases.pipe(
      Effect.tap((releases) => store({ fetchedAt: now, releases })),
      Effect.catchCause((cause) => {
        const headers = failedResponseHeaders(cause)
        const warn = Effect.logWarning(
          'GitHub releases unavailable',
          cause
        ).pipe(
          Effect.annotateLogs({
            rateLimitRemaining: headers['x-ratelimit-remaining'],
            rateLimitReset: headers['x-ratelimit-reset'],
            retryAfter: headers['retry-after'],
          })
        )
        return Option.isNone(stored)
          ? Effect.andThen(warn, Effect.failCause(cause))
          : warn.pipe(
              Effect.andThen(
                store({ ...stored.value, retryAfter: retryAt(now, headers) })
              ),
              Effect.as(stored.value.releases)
            )
      })
    )
  })

  return {
    draft: Effect.fn(function* draft(version: string, commitId?: string) {
      const { data: release } = yield* Effect.promise(() =>
        github.rest.repos.createRelease({
          ...repo,
          draft: true,
          generate_release_notes: true,
          name: version,
          tag_name: `v${version}`,
          target_commitish: commitId || undefined,
        })
      )

      if (release.body) {
        const notes = release.body
        yield* generateReleaseNotes({
          notes,
          signal: AbortSignal.timeout(20_000),
        }).pipe(
          Effect.andThen((body) =>
            Effect.tryPromise(() =>
              github.rest.repos.updateRelease({
                ...repo,
                body,
                release_id: release.id,
                // WARN(engine): Without tag_name GitHub resets a draft's tag to untagged-<hash>.
                tag_name: release.tag_name,
              })
            )
          ),
          Effect.ignore
        )
      }

      if (config.ALERTS_EMAIL) {
        const to = config.ALERTS_EMAIL
        yield* emails.send({
          props: { url: release.html_url, version },
          subject: `Release ${version} is drafted`,
          template: 'ReleaseDrafted',
          to,
        })
      }

      return release
    }),
    // WARN(engine): Cloud Run reaches GitHub from shared Google IPs whose anonymous 60 requests an hour other tenants spend: serve the Redis copy stale on failure.
    list: yield* Effect.gen(function* list() {
      const stored = yield* readStored
      const now = yield* Clock.currentTimeMillis
      if (
        Option.isSome(stored) &&
        (now < stored.value.fetchedAt + FRESH_FOR_MS ||
          now < (stored.value.retryAfter ?? 0))
      ) {
        return stored.value.releases
      }
      return yield* background.finish(refresh(stored, now))
    }).pipe(Effect.orDie, Effect.cachedWithTTL('1 minute')),
  }
})

export class Releases extends Context.Service<
  Releases,
  Effect.Success<typeof make>
>()('release-announcement/Releases') {
  static readonly layer = Layer.effect(this, make)
}
