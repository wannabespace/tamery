import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

export const sortOptions = [
  { value: 'date-desc', label: 'Date (newest first)' },
  { value: 'date-asc', label: 'Date (oldest first)' },
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'name-desc', label: 'Name (Z–A)' },
] as const

export const sortValue = createWebStorageValue({
  type: 'localStorage',
  key: 'connections-list-sort',
  schema: z.string().pipe(z.custom<(typeof sortOptions)[number]['value']>()),
  defaultValue: 'date-desc',
})

export const groupOptions = [
  { value: 'label', label: 'Group by label' },
  { value: 'type', label: 'Group by type' },
  { value: 'none', label: 'No grouping' },
] as const

export const groupValue = createWebStorageValue({
  type: 'localStorage',
  key: 'connections-list-group',
  schema: z.string().pipe(z.custom<(typeof groupOptions)[number]['value']>()),
  defaultValue: 'label',
})
