import { Context } from 'effect'

import type { redis } from '~/lib/redis'

export class Redis extends Context.Service<Redis, typeof redis>()(
  'platform/Redis'
) {}
