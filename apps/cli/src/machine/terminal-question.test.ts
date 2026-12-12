import { expect, test } from 'bun:test'

import { Effect } from 'effect'

import { oneAtATime, sayInTerminal } from './terminal-question'

test('a line printed while a terminal question is open waits until it closes, so the prompt never redraws over it', async () => {
  const printed: string[] = []
  await Effect.runPromise(
    oneAtATime.withPermits(1)(
      Effect.gen(function* questionOpen() {
        yield* sayInTerminal(() => printed.push('Did not allow Chrome.'))
        yield* Effect.sleep('20 millis')
        expect(printed).toStrictEqual([])
      })
    )
  )
  await Effect.runPromise(Effect.sleep('20 millis'))
  expect(printed).toStrictEqual(['Did not allow Chrome.'])
})
