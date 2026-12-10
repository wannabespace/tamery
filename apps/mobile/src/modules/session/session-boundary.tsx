import { useEffect } from 'react'

import { restoreSession } from '~/core/auth/restore-session'
import { signOutOrAlert } from '~/core/auth/sign-out'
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
      void signOutOrAlert(reason)
    }
  }, [expired, reason])

  return session
}
