import { Context } from 'effect'

import type { redis } from './redis'

export class Redis extends Context.Service<Redis, typeof redis>()('Redis') {}
