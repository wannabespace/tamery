import { Effect } from 'effect'
import { useEffect } from 'react'

import { getDue } from './waits'

const CHECK_MS = 15_000

const loadResume = () => import('./resume')

// WARN(engine): Polled, not one timer to the reset: a timer stops while the computer sleeps.
export const useResumeChats = () => {
  useEffect(() => {
    const check = () => {
      const due = getDue()
      if (due.length > 0 && navigator.onLine) {
        void loadResume().then(({ resumeChats }) =>
          Effect.runPromise(resumeChats(due))
        )
      }
    }
    check()
    const timer = setInterval(check, CHECK_MS)
    return () => clearInterval(timer)
  }, [])
}
