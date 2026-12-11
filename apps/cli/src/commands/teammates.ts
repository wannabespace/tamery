import process from 'node:process'

import { isCancel, log, multiselect } from '@clack/prompts'
import { Effect } from 'effect'

import { Analytics } from '../analytics'
import { pairings } from '../machine/pairings'
import { paint } from '../paint'

export const teammates = Effect.gen(function* teammates() {
  const paired = pairings.teammates()
  if (paired.length === 0) {
    log.info('No teammate runs queries through this computer.')
    return
  }
  if (!process.stdin.isTTY) {
    log.message(paired.map(({ label }) => label).join('\n'))
    return
  }
  const picked = yield* Effect.promise(() =>
    multiselect({
      message: 'Remove which teammates? They pair again only if you allow it.',
      options: paired.map(({ browserId, label }) => ({
        label,
        value: browserId,
      })),
      required: false,
    })
  )
  if (isCancel(picked) || picked.length === 0) {
    return
  }
  for (const browserId of picked) {
    pairings.remove(browserId)
  }
  const analytics = yield* Analytics
  yield* analytics.capture('machine_teammates_removed', {
    count: picked.length,
  })
  log.success(
    `Removed ${paint.bold(String(picked.length))} ${picked.length === 1 ? 'teammate' : 'teammates'}.`
  )
})
