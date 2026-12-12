import { Context, Effect, Layer } from 'effect'

import { machineIdentity } from './machine/identity'
import { pairings } from './machine/pairings'
import { sharedConnections } from './machine/shared-connections'
import type { VaultAccount } from './vault'
import { Vault } from './vault'

const make = Effect.gen(function* makeLocalAccount() {
  const vault = yield* Vault
  const reset = Effect.gen(function* resetLocalAccount() {
    yield* vault.reset
    pairings.reset()
    sharedConnections.reset()
    pairings.resetTeammates()
    machineIdentity.reset()
  })
  return {
    reset,
    set: Effect.fn(function* setLocalAccount(account: VaultAccount) {
      const previous = yield* vault.account
      if (previous && previous.id !== account.id) {
        yield* reset
      }
      yield* vault.setAccount(account)
    }),
  }
})

export class LocalAccount extends Context.Service<
  LocalAccount,
  Effect.Success<typeof make>
>()('cli/LocalAccount') {
  static readonly layer = Layer.effect(this, make)
}
