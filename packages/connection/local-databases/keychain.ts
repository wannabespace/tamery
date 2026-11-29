import { toError } from '@tamery/shared/utils'
import { Result } from 'better-result'

import type { Unlocked } from './local-database'
import { NOTHING_UNLOCKED } from './local-database'

const DENIED = /^Platform failure/u

export const keychainPassword = async ({
  account,
  service,
}: {
  account?: string
  service: string
}): Promise<Unlocked> => {
  if (process.platform !== 'darwin') {
    return NOTHING_UNLOCKED
  }
  const result = await Result.tryPromise(async () => {
    // oxlint-disable-next-line tamery/no-comments
    // Dynamic import: the machine's single-file binary ships without native modules, so there it fails and the user types the password.
    const { AsyncEntry, findCredentialsAsync } =
      await import('@napi-rs/keyring')
    if (account !== undefined) {
      return new AsyncEntry(service, account).getPassword()
    }
    const [credential] = await findCredentialsAsync(service)
    return credential?.password
  })
  return result.match({
    err: ({ cause }) => ({
      password: '',
      withheld: DENIED.test(toError(cause).message),
    }),
    ok: (password) => ({ password: password ?? '', withheld: false }),
  })
}
