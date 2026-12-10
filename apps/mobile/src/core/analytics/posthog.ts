import { POSTHOG_API_HOST } from '@tamery/shared/telemetry/posthog'
import { sanitizeLogData } from '@tamery/shared/telemetry/sanitize-log'
import { onlineManager } from '@tanstack/react-query'
import type { PostHog, PostHogOptions } from 'posthog-react-native'

import { env } from '../env'
import { analyticsEnabled } from '../storage/preferences'

let instance: Promise<PostHog> | null = null
let identity: Parameters<PostHog['identify']> | null = null

const applyChoice = (client: PostHog) =>
  analyticsEnabled.get() ? client.optIn() : client.optOut()

type BeforeSend = Extract<
  NonNullable<PostHogOptions['before_send']>,
  (...args: never[]) => unknown
>

// WARN(security): An exception can carry a connection string or a token, and one raised offline is a dropped network, not a bug.
export const beforeSend: BeforeSend = (event) => {
  if (event.event !== '$exception') {
    return event
  }
  if (!onlineManager.isOnline()) {
    return null
  }
  return { ...event, properties: sanitizeLogData(event.properties) }
}

const init = async () => {
  const { PostHog: PostHogClient } = await import('posthog-react-native')
  const client = new PostHogClient(env.POSTHOG_TOKEN ?? '', {
    before_send: beforeSend,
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
