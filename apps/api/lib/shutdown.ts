import process from 'node:process'

import { db } from '@tamery/db'
import { sleep } from '@tamery/shared/utils'

import { runtime } from '~/runtime'

// WARN: Must stay under Cloud Run's fixed 10 seconds between SIGTERM and its kill.
const DRAIN_LIMIT_MS = 8000

export const shutdown = async () => {
  await Promise.race([
    runtime.dispose().then(() => db.$client.end()),
    sleep(DRAIN_LIMIT_MS),
  ])
  process.exit(0)
}
