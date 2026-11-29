import process from 'node:process'

import { confirm, isCancel, log } from '@clack/prompts'
import { Effect, Semaphore } from 'effect'

import { paint } from '../paint'

const oneAtATime = Semaphore.makeUnsafe(1)

// WARN: clack leaves a prompt its own `signal` aborts drawn as open, so close it with Ctrl+C: Escape reads as a cursor key and flips a yes/no.
const dismissPrompt = () => {
  process.stdin.emit('keypress', '\u0003', {
    ctrl: true,
    name: 'c',
    sequence: '\u0003',
  })
  log.message(
    paint.dim(
      'Closed here: answered in another terminal, or nobody answered in time.'
    )
  )
}

/** WARN: No is preselected: Enter must never grant access to a request the user did not read. Interrupting it closes the prompt. */
export const askInTerminal = (message: string) =>
  oneAtATime.withPermits(1)(
    Effect.promise(async (signal) => {
      signal.addEventListener('abort', dismissPrompt, { once: true })
      const answer = await confirm({ initialValue: false, message })
      signal.removeEventListener('abort', dismissPrompt)
      return isCancel(answer) ? null : answer
    })
  )
