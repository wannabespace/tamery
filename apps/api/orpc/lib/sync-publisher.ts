import { RedisPublisher } from '@orpc/publisher/redis'
import type { Type } from 'arktype'
import { type } from 'arktype'

import { redis, redisSubscriber } from '~/lib/redis'

export function createSyncOutputSchema<const T>(
  schema: type.validate<T>
): type.instantiate<
  | { type: '"insert"'; value: T }
  | { type: '"update"'; value: T }
  | { type: '"delete"'; key: 'string.uuid.v7' }
>
export function createSyncOutputSchema(schema: Type) {
  return type.or(
    type({ type: '"insert"', value: schema }),
    type({ type: '"update"', value: schema }),
    type({ key: 'string.uuid.v7', type: '"delete"' })
  )
}

export const createSyncPublisher = <
  T extends Type<{ type: 'insert' | 'update' | 'delete' }>,
>(
  _output: T,
  prefix: string
) =>
  new RedisPublisher<Record<string, T['inferIn']>>(redis, {
    prefix,
    subscriber: redisSubscriber,
  })
