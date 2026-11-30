import process from 'node:process'

import { sleep } from '@tamery/shared/utils'

import { runtime } from '~/runtime'

import { posthog } from './posthog'

// WARN: Must stay under Cloud Run's fixed 10 seconds between SIGTERM and its kill.
const DRAIN_LIMIT_MS = 8000

const drain = async () => {
  await runtime.dispose()
  await posthog?.shutdown()
}

export const shutdown = async () => {
  await Promise.race([drain(), sleep(DRAIN_LIMIT_MS)])
  process.exit(0)
}
