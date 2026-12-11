import { generateReleaseNotes } from '@tamery/ai/server/features'
import { GITHUB_REPO_NAME, GITHUB_REPO_OWNER } from '@tamery/shared/constants'
import { Cause, Context, Effect, Exit, Layer, Ref, Schema } from 'effect'

import { ApiConfig } from '~/platform/config'
import { Emails } from '~/platform/emails'
import { GitHub } from '~/platform/github'

import { releaseAnnouncement } from './release-announcement'

const repo = { owner: GITHUB_REPO_OWNER, repo: GITHUB_REPO_NAME }

const releasesUrl = new URL(
  `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`
)
releasesUrl.searchParams.set('per_page', '100')

const gitHubRelease = Schema.Struct({
  assets: Schema.Array(
    Schema.Struct({
      browser_download_url: Schema.String,
      content_type: Schema.String,
    })
  ),
  body: Schema.NullOr(Schema.String),
  created_at: Schema.String,
  draft: Schema.Boolean,
  id: Schema.Number,
  name: Schema.NullOr(Schema.String),
  published_at: Schema.NullOr(Schema.String),
  tag_name: Schema.String,
})

const decodeReleases = Schema.decodeUnknownEffect(Schema.Array(gitHubRelease))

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

const fetchReleases = Effect.fn(function* fetchReleases(etag: string | null) {
  const fetched = yield* Effect.tryPromise({
    catch: (cause) =>
      cause instanceof Error
        ? cause
        : new Error('GitHub releases request failed'),
    try: async (signal) => {
      const response = await fetch(releasesUrl, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'tamery',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(etag ? { 'If-None-Match': etag } : {}),
        },
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      })
      if (response.status === 304) {
        return null
      }
      if (!response.ok) {
        throw new Error(`GitHub releases responded ${response.status}`)
      }
      return {
        etag: response.headers.get('etag') || null,
        json: await response.json(),
      }
    },
  })
  if (!fetched) {
    return null
  }
  const releases = yield* decodeReleases(fetched.json)
  return { etag: fetched.etag, releases: publishedReleases(releases) }
})

const make = Effect.gen(function* makeReleases() {
  const emails = yield* Emails
  const config = yield* ApiConfig
  const github = yield* GitHub
  const remembered = yield* Ref.make<{
    etag: string | null
    releases: ReturnType<typeof publishedReleases>
  } | null>(null)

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
    // WARN(engine): Unauthenticated GitHub allows 60 requests an hour per IP; a failed refresh answers the last list or an empty one, because a thrown error is an RPC 500.
    list: yield* Effect.gen(function* refresh() {
      const stored = yield* Ref.get(remembered)
      const outcome = yield* Effect.exit(fetchReleases(stored?.etag ?? null))
      if (Exit.isFailure(outcome)) {
        const reason = Cause.squash(outcome.cause)
        yield* Effect.logWarning('GitHub releases unavailable').pipe(
          Effect.annotateLogs({
            reason: reason instanceof Error ? reason.message : String(reason),
          })
        )
        return stored?.releases ?? []
      }
      if (!outcome.value) {
        return stored?.releases ?? []
      }
      yield* Ref.set(remembered, outcome.value)
      return outcome.value.releases
    }).pipe(Effect.cachedWithTTL('15 minutes')),
  }
})

export class Releases extends Context.Service<
  Releases,
  Effect.Success<typeof make>
>()('release-announcement/Releases') {
  static readonly layer = Layer.effect(this, make)
}
