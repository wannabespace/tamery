import { onlineManager } from '@tanstack/react-query'
import { useEffect } from 'react'

import { getDue } from '~/core/chat/limit-waits'
import { resumeChat } from '~/core/chat/resume'

const CHECK_MS = 15_000

// WARN(engine): Polled, not one timer to the reset: iOS stops timers while the app is in the background.
export const useResumeChats = () => {
  useEffect(() => {
    const check = () => {
      if (onlineManager.isOnline()) {
        void Promise.all(getDue().map(resumeChat))
      }
    }
    check()
    const timer = setInterval(check, CHECK_MS)
    return () => clearInterval(timer)
  }, [])
}
