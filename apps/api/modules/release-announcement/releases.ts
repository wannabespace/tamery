import { generateReleaseNotes } from '@tamery/ai/features'
import { GITHUB_REPO_NAME, GITHUB_REPO_OWNER } from '@tamery/shared/constants'
import { silently } from '@tamery/shared/utils'
import { Context, Effect, Layer } from 'effect'

import { env } from '~/env'
import { octokit } from '~/lib/octokit'
import { sendEmail } from '~/lib/resend'

import { releaseAnnouncement } from './release-announcement'

const repo = { owner: GITHUB_REPO_OWNER, repo: GITHUB_REPO_NAME }

const make = Effect.succeed({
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
      yield* Effect.promise(() =>
        silently(async () => {
          const body = await generateReleaseNotes({
            notes,
            signal: AbortSignal.timeout(20_000),
          })
          await octokit.rest.repos.updateRelease({
            ...repo,
            body,
            release_id: release.id,
            // WARN: Without tag_name GitHub resets a draft's tag to untagged-<hash>.
            tag_name: release.tag_name,
          })
        })
      )
    }

    if (env.ALERTS_EMAIL) {
      const to = env.ALERTS_EMAIL
      yield* Effect.promise(() =>
        sendEmail({
          props: { url: release.html_url, version },
          subject: `Release ${version} is drafted`,
          template: 'ReleaseDrafted',
          to,
        })
      )
    }

    return release
  }),
  list: Effect.fn(function* list() {
    const { data } = yield* Effect.promise(() =>
      octokit.repos.listReleases({ ...repo, per_page: 100 })
    )

    return data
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
  }),
})

export class Releases extends Context.Service<
  Releases,
  Effect.Success<typeof make>
>()('release-announcement/Releases') {
  static readonly layer = Layer.effect(this, make)
}
