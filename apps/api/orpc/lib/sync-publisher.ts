import { Effect } from 'effect'
import { z } from 'zod'

import { LegacyPublisher as Publisher } from '~/platform/legacy-publisher'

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
  Publisher.pipe(
    Effect.map((publisher) => publisher<z.input<T> & object>(prefix))
  )
