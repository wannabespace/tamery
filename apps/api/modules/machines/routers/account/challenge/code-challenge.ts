import { RedisPublisher } from '@orpc/publisher/redis'

import { redis, redisSubscriber } from '~/lib/redis'

export const codeChallengePublisher = new RedisPublisher<
  Record<string, { ready: boolean }>
>(redis, {
  prefix: 'orpc:publisher:code-challenge:',
  subscriber: redisSubscriber,
})
