import { log } from '@clack/prompts'
import { Effect } from 'effect'

import { paint } from '../paint'
import { getAccount } from '../sign-in'
import { Vault } from '../vault'

export const login = Effect.gen(function* login() {
  const vault = yield* Vault
  const saved = yield* vault.account
  const current = yield* getAccount()
  if (current.token === saved?.token) {
    log.info(
      `Signed in as ${paint.bold(current.email)}. Run ${paint.accent('tamery logout')} to switch accounts.`
    )
  }
})
