import type { PostHog } from 'posthog-react-native'

import { posthog } from '../analytics/posthog'

// WARN(cast): The shared chat code passes plain event properties; PostHog's type only narrows them to JSON.
export const capture = (event: string, properties?: Record<string, unknown>) =>
  posthog.capture(event, properties as Parameters<PostHog['capture']>[1])
