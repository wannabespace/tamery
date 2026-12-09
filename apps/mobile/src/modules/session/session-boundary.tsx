import { Effect } from 'effect'
import { useEffect } from 'react'
import { Alert } from 'react-native'

import { restoreSession } from '~/core/auth/restore-session'
import { signOut } from '~/core/auth/sign-out'
import { runtime } from '~/core/runtime'

import { useSession } from './use-session'

export const useSessionBoundary = () => {
  const session = useSession()
  const expired = session.status === 'expired'
  const reason = session.status === 'expired' ? session.reason : null

  useEffect(() => {
    void runtime.runPromise(restoreSession)
  }, [])

  useEffect(() => {
    if (expired) {
      void runtime.runPromise(
        signOut(reason).pipe(
          Effect.catchTag('KeychainLocked', (locked) =>
            Effect.sync(() => Alert.alert('Could not sign out', locked.message))
          )
        )
      )
    }
  }, [expired, reason])

  return session
}
