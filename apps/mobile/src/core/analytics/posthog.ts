import { POSTHOG_API_HOST } from '@tamery/shared/telemetry/posthog'
import type { PostHog } from 'posthog-react-native'

import { env } from '../env'
import { analyticsEnabled } from '../storage/preferences'

let instance: Promise<PostHog> | null = null
let identity: Parameters<PostHog['identify']> | null = null

const applyChoice = (client: PostHog) =>
  analyticsEnabled.get() ? client.optIn() : client.optOut()

const init = async () => {
  const { PostHog: PostHogClient } = await import('posthog-react-native')
  const client = new PostHogClient(env.POSTHOG_TOKEN ?? '', {
    captureAppLifecycleEvents: false,
    host: POSTHOG_API_HOST,
  })
  await client.register({ app: 'mobile', platform: 'mobile' })
  await applyChoice(client)
  analyticsEnabled.subscribe(() => applyChoice(client))
  if (identity) {
    client.identify(...identity)
  }
  return client
}

// WARN(engine): Keep sending identify/reset while opted out, or the next opt-in sends events under the previous user's id.
const withClient = async (run: (client: PostHog) => void) => {
  if (env.POSTHOG_TOKEN && (analyticsEnabled.get() || instance)) {
    run(await (instance ??= init()))
  }
}

export const posthog = {
  capture: (...args: Parameters<PostHog['capture']>) =>
    withClient((client) => client.capture(...args)),
  captureException: (...args: Parameters<PostHog['captureException']>) =>
    withClient((client) => client.captureException(...args)),
  identify: (...args: Parameters<PostHog['identify']>) => {
    identity = args
    return withClient((client) => client.identify(...args))
  },
  reset: () => {
    identity = null
    return withClient((client) => {
      client.reset()
      void applyChoice(client)
    })
  },
}
