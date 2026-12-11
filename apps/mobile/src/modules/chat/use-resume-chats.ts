import { onlineManager } from '@tanstack/react-query'
import { Effect } from 'effect'
import { useEffect } from 'react'

import { getDue } from '~/core/chat/limit-waits'
import { resumeChats } from '~/core/chat/resume'

const CHECK_MS = 15_000

// WARN(engine): Polled, not one timer to the reset: iOS stops timers while the app is in the background.
export const useResumeChats = () => {
  useEffect(() => {
    const check = () => {
      if (onlineManager.isOnline()) {
        void Effect.runPromise(resumeChats(getDue()))
      }
    }
    check()
    const timer = setInterval(check, CHECK_MS)
    return () => clearInterval(timer)
  }, [])
}
