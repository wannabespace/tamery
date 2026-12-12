import process from 'node:process'

import { confirm, isCancel, log } from '@clack/prompts'
import { Effect, Semaphore } from 'effect'

import { paint } from '../paint'

export const oneAtATime = Semaphore.makeUnsafe(1)

const TYPE_AHEAD_MS = 50

/** WARN(security): A key typed before a question opens would answer it, so a stray `y` grants access: flowing with no listener drops what waits. */
export const dropTypeAhead = (
  input: NodeJS.ReadableStream & { setRawMode: (mode: boolean) => unknown }
) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      input.setRawMode(true)
      input.resume()
    }),
    () => Effect.sleep(TYPE_AHEAD_MS),
    () =>
      Effect.sync(() => {
        input.pause()
        input.setRawMode(false)
      })
  )

// WARN(engine): clack leaves a prompt its own `signal` aborts drawn as open, so close it with Ctrl+C, as Escape reads as a cursor key and flips a yes/no.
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

/** WARN(engine): clack redraws an open prompt over a line printed meanwhile and loses it, so the line waits for the prompt to close. */
export const sayInTerminal = (say: () => void) =>
  Effect.asVoid(Effect.forkDetach(oneAtATime.withPermits(1)(Effect.sync(say))))

/** WARN(security): No is preselected, so Enter never grants access to a request the user did not read. */
export const askInTerminal = (message: string) =>
  oneAtATime.withPermits(1)(
    dropTypeAhead(process.stdin).pipe(
      Effect.andThen(
        Effect.promise(async (signal) => {
          signal.addEventListener('abort', dismissPrompt, { once: true })
          const answer = await confirm({ initialValue: false, message })
          signal.removeEventListener('abort', dismissPrompt)
          return isCancel(answer) ? null : answer
        })
      )
    )
  )
