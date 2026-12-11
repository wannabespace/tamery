import process from 'node:process'

import { isCancel, log, multiselect } from '@clack/prompts'
import { BadRequest } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { Analytics } from '../analytics'
import { pairings } from '../machine/pairings'
import { paint } from '../paint'

const describe = ({ id, label }: { id: string; label: string }) =>
  `${paint.bold(label)} ${paint.dim(id)}`

export const teammates = Effect.fn(function* teammates(flags: {
  allow: string | null
  remove: string | null
}) {
  const removed = pairings.removedTeammates()
  const known = new Map(
    [...pairings.teammates(), ...removed].map(({ id, label }) => [id, label])
  )
  const isRemoved = new Set(removed.map(({ id }) => id))
  let toRemove: string[] = []
  let toAllow: string[] = []
  if (flags.remove || flags.allow) {
    for (const id of [flags.remove, flags.allow]) {
      if (id && !known.has(id)) {
        return yield* new BadRequest({
          message: `No teammate ${id} uses this computer.`,
        })
      }
    }
    toRemove = flags.remove ? [flags.remove] : []
    toAllow = flags.allow ? [flags.allow] : []
  } else {
    if (known.size === 0) {
      log.info('No teammate runs queries through this computer.')
      return
    }
    if (!process.stdin.isTTY) {
      log.message(
        [
          ...[...known].map(
            ([id, label]) =>
              `${describe({ id, label })}${isRemoved.has(id) ? ' (removed)' : ''}`
          ),
          paint.dim(
            `Remove one with ${paint.accent('tamery machine teammates --remove <id>')}, let one back with ${paint.accent('--allow <id>')}.`
          ),
        ].join('\n')
      )
      return
    }
    const picked = yield* Effect.promise(() =>
      multiselect({
        initialValues: [...isRemoved],
        message:
          'Which teammates may not use this computer? Tamery lets the rest in on what you share.',
        options: [...known].map(([value, label]) => ({ label, value })),
        required: false,
      })
    )
    if (isCancel(picked)) {
      return
    }
    toRemove = picked.filter((id) => !isRemoved.has(id))
    toAllow = [...isRemoved].filter((id) => !picked.includes(id))
  }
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
