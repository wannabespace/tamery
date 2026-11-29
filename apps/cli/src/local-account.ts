import { machineIdentity } from './machine/identity'
import { pairings } from './machine/pairings'
import type { VaultAccount } from './vault'
import { vault } from './vault'

export const localAccount = {
  reset: async () => {
    await vault.reset()
    pairings.reset()
    machineIdentity.reset()
  },
  set: async (account: VaultAccount) => {
    const previous = await vault.account()
    if (previous && previous.id !== account.id) {
      await localAccount.reset()
    }
    await vault.setAccount(account)
  },
}
