import { createStore } from 'seitu'

export const bearerToken = createStore<string | null>(null)

export const BEARER_TOKEN_ITEM = 'bearer-token'
