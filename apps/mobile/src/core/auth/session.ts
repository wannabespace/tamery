import { createStore } from 'seitu'

import type { SessionUser } from '../storage/preferences'

export type SessionState =
  | { status: 'loading' }
  | { message: string; status: 'failed' }
  | { notice: string | null; status: 'signedOut' }
  | { status: 'signedIn'; user: typeof SessionUser.Type }
  | { reason: string | null; status: 'expired' }

export const sessionStore = createStore<SessionState>({ status: 'loading' })

export const expireSession = (reason: string | null = null) =>
  sessionStore.set({ reason, status: 'expired' })
