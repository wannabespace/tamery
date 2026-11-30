import { log } from '@clack/prompts'
import { Effect } from 'effect'

import { NotSignedIn } from '../errors'
import { paint } from '../paint'
import { Vault } from '../vault'

export const whoami = Effect.gen(function* whoami() {
  const vault = yield* Vault
  const account = yield* vault.account
  if (!account) {
    return yield* new NotSignedIn()
  }
  log.info(`Signed in as ${paint.bold(account.email)}`)
})
