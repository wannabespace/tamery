import { generateReleaseNotes } from '@tamery/ai/features'
import { GITHUB_REPO_NAME, GITHUB_REPO_OWNER } from '@tamery/shared/constants'
import { Context, Effect, Exit, Layer } from 'effect'

import { env } from '~/env'
import { octokit } from '~/lib/octokit'
import { Emails } from '~/lib/resend'

import { releaseAnnouncement } from './release-announcement'

const repo = { owner: GITHUB_REPO_OWNER, repo: GITHUB_REPO_NAME }

const make = Effect.gen(function* makeReleases() {
  const emails = yield* Emails

  return {
    draft: Effect.fn(function* draft(version: string, commitId?: string) {
      const { data: release } = yield* Effect.promise(() =>
        octokit.rest.repos.createRelease({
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
              octokit.rest.repos.updateRelease({
                ...repo,
                body,
                release_id: release.id,
                // WARN: Without tag_name GitHub resets a draft's tag to untagged-<hash>.
                tag_name: release.tag_name,
              })
            )
          ),
          Effect.ignore
        )
      }

      if (env.ALERTS_EMAIL) {
        const to = env.ALERTS_EMAIL
        yield* emails.send({
          props: { url: release.html_url, version },
          subject: `Release ${version} is drafted`,
          template: 'ReleaseDrafted',
          to,
        })
      }

      return release
    }),
    list: yield* Effect.promise(() =>
      octokit.repos.listReleases({ ...repo, per_page: 100 })
    ).pipe(
      Effect.map(({ data }) =>
        data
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
      ),
      Effect.cachedWithTTL((exit) => (Exit.isSuccess(exit) ? '1 hour' : 0))
    ),
  }
})

export class Releases extends Context.Service<
  Releases,
  Effect.Success<typeof make>
>()('release-announcement/Releases') {
  static readonly layer = Layer.effect(this, make)
}
