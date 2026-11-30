import { RedisPublisher } from '@orpc/publisher/redis'
import { z } from 'zod'

import { redis, redisSubscriber } from '~/lib/redis'

export const createSyncOutputSchema = <T extends z.ZodType>(schema: T) =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('insert'), value: schema }),
    z.object({ type: z.literal('update'), value: schema }),
    z.object({ key: z.uuidv7(), type: z.literal('delete') }),
  ])

export const createSyncPublisher = <
  T extends z.ZodType<{ type: 'insert' | 'update' | 'delete' }>,
>(
  _output: T,
  prefix: string
) =>
  new RedisPublisher<Record<string, z.input<T> & object>>(redis, {
    prefix,
    subscriber: redisSubscriber,
  })
