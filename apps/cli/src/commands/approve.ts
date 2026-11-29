import { log, spinner } from '@clack/prompts'
import { Effect } from 'effect'

import { approvals } from '../machine/approvals'
import { askInTerminal } from '../machine/terminal-question'
import { paint } from '../paint'

const POLL_MS = 500

export const approve = Effect.gen(function* approve() {
  if (approvals.waiting().length === 0) {
    const waiting = spinner()
    waiting.start(
      'Waiting for a browser. Click Connect next to this machine in Tamery → Settings → Machines.'
    )
    yield* Effect.sleep(POLL_MS).pipe(
      Effect.repeat({ while: () => approvals.waiting().length === 0 })
    )
    waiting.stop('A browser asks to connect')
  }
  for (const request of approvals.waiting()) {
    const allowed = yield* askInTerminal(request.question)
    if (allowed === null) {
      return
    }
    approvals.decide(request.id, allowed)
    log.message(paint.dim(allowed ? 'Allowed.' : 'Declined.'))
  }
})
