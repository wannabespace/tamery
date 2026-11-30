import { Octokit } from '@octokit/rest'
import { Context, Effect, Layer, Redacted } from 'effect'

import { ApiConfig } from './config'

interface GitHubClient {
  readonly rest: Octokit['rest']
}

export class GitHub extends Context.Service<GitHub, GitHubClient>()(
  'platform/GitHub'
) {
  static readonly layer = Layer.effect(
    this,
    ApiConfig.pipe(
      Effect.map(
        ({ GITHUB_TOKEN }) =>
          new Octokit({ auth: GITHUB_TOKEN && Redacted.value(GITHUB_TOKEN) })
      )
    )
  )
}
