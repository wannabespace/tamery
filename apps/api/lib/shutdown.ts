import process from 'node:process'

import { sleep } from '@tamery/shared/utils'

import { runtime } from '~/runtime'

const DRAIN_LIMIT_MS = 8000

export const shutdown = async () => {
  await Promise.race([runtime.dispose(), sleep(DRAIN_LIMIT_MS)])
  process.exit(0)
}
