import { generateReleaseNotes } from '@tamery/ai/server/features'
import { GITHUB_REPO_NAME, GITHUB_REPO_OWNER } from '@tamery/shared/constants'
import { Context, Effect, Exit, Layer } from 'effect'

import { ApiConfig } from '~/platform/config'
import { Emails } from '~/platform/emails'
import { GitHub } from '~/platform/github'

import { releaseAnnouncement } from './release-announcement'

const repo = { owner: GITHUB_REPO_OWNER, repo: GITHUB_REPO_NAME }

const make = Effect.gen(function* makeReleases() {
  const emails = yield* Emails
  const config = yield* ApiConfig
  const github = yield* GitHub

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
    list: yield* Effect.promise(() =>
      github.rest.repos.listReleases({ ...repo, per_page: 100 })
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
