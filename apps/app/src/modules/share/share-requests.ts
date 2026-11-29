import { createStore } from 'seitu'

export const shareRequests = createStore<string | null>(null)

export const getShareRequestKey = (
  resourceId: string,
  schema: string,
  table: string
) => `${resourceId}:${schema}:${table}`
