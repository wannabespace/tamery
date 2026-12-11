import process from 'node:process'

import { isCancel, log, multiselect } from '@clack/prompts'
import { Effect } from 'effect'

import { Analytics } from '../analytics'
import { pairings } from '../machine/pairings'
import { paint } from '../paint'

export const teammates = Effect.gen(function* teammates() {
  const removed = pairings.removedTeammates()
  const known = new Map(
    [...pairings.teammates(), ...removed].map(({ id, label }) => [id, label])
  )
  if (known.size === 0) {
    log.info('No teammate runs queries through this computer.')
    return
  }
  if (!process.stdin.isTTY) {
    log.message([...known.values()].join('\n'))
    return
  }
  const picked = yield* Effect.promise(() =>
    multiselect({
      initialValues: removed.map(({ id }) => id),
      message:
        'Which teammates may not use this computer? Tamery lets the rest in on what you share.',
      options: [...known].map(([value, label]) => ({ label, value })),
      required: false,
    })
  )
  if (isCancel(picked)) {
    return
  }
  const isRemoved = new Set(removed.map(({ id }) => id))
  const toRemove = picked.filter((id) => !isRemoved.has(id))
  const toAllow = [...isRemoved].filter((id) => !picked.includes(id))
  for (const id of toRemove) {
    pairings.removeTeammate({ id, label: known.get(id) ?? id })
  }
  for (const id of toAllow) {
    pairings.allowTeammate(id)
  }
  const analytics = yield* Analytics
  yield* analytics.capture('machine_teammates_set', {
    allowed: toAllow.length,
    removed: toRemove.length,
  })
  log.success(
    `Removed ${paint.bold(String(toRemove.length))}, let back ${paint.bold(String(toAllow.length))}.`
  )
})
