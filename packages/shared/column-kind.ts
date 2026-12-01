import { z } from 'zod'

export const columnKind = z.enum([
  'binary',
  'boolean',
  'date',
  'json',
  'key',
  'link',
  'list',
  'number',
  'select',
  'text',
  'time',
  'uuid',
])

export type ColumnKind = z.infer<typeof columnKind>
