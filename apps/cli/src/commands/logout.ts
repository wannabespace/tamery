import { log } from '@clack/prompts'
import { Effect } from 'effect'

import { Analytics } from '../analytics'
import { Api } from '../api'
import { LocalAccount } from '../local-account'
import { machineIdentity } from '../machine/identity'
import { paint } from '../paint'
import { Vault } from '../vault'

export const logout = Effect.gen(function* logout() {
  const api = yield* Api
  const vault = yield* Vault
  const current = yield* vault.account.pipe(
    Effect.catchCause(() => Effect.succeed(null))
  )
  if (current) {
    const analytics = yield* Analytics
    yield* analytics.capture('signed_out', {})
    const id = machineIdentity.saved()
    if (id) {
      yield* api.rpc.machines.remove({ id }).pipe(Effect.ignore)
    }
    yield* api.signOut(current.token)
  }
  const localAccount = yield* LocalAccount
  yield* localAccount.reset
  log.success(
    current
      ? `Signed out of ${paint.bold(current.email)}. Saved secrets and paired browsers are gone.`
      : 'Not signed in. Saved secrets and paired browsers are gone.'
  )
})
