import process from 'node:process'

import { confirm, isCancel, log } from '@clack/prompts'

import { paint } from '../paint'

let queue: Promise<unknown> = Promise.resolve()

// oxlint-disable-next-line tamery/no-comments
// clack leaves a prompt its own `signal` aborts drawn as open, so close it with Ctrl+C: Escape reads as a cursor key and flips a yes/no.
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

// oxlint-disable-next-line tamery/no-comments
/** No is preselected: Enter must never grant access to a request the user did not read. */
export const askInTerminal = (message: string, signal?: AbortSignal) => {
  const asked = queue.then(async () => {
    if (signal?.aborted) {
      return null
    }
    signal?.addEventListener('abort', dismissPrompt, { once: true })
    const answer = await confirm({ initialValue: false, message })
    signal?.removeEventListener('abort', dismissPrompt)
    return isCancel(answer) ? null : answer
  })
  queue = asked
  return asked
}
