import { toError } from '@tamery/shared/utils'
import { Context, Effect, Layer, Redacted } from 'effect'

import { KeychainDenied, KeychainFailed } from './errors'
import type { Unlocked } from './local-database'
import { NOTHING_UNLOCKED } from './local-database'

const DENIED = /^Platform failure/u

interface KeychainItem {
  account?: string
  service: string
}

export class Keychain extends Context.Service<
  Keychain,
  {
    read: (
      item: KeychainItem
    ) => Effect.Effect<
      Redacted.Redacted | null,
      KeychainDenied | KeychainFailed
    >
  }
>()('connection/Keychain') {
  static readonly layer = Layer.succeed(this, {
    read: ({ account, service }: KeychainItem) =>
      Effect.tryPromise({
        catch: (cause) =>
          DENIED.test(toError(cause).message)
            ? new KeychainDenied({ message: 'The Keychain refused the read' })
            : new KeychainFailed({
                cause: Redacted.make(cause),
                message: "The Keychain couldn't be read",
              }),
        try: async () => {
          // WARN: Dynamic import: the machine's single-file binary ships without native modules.
          const { AsyncEntry, findCredentialsAsync } =
            await import('@napi-rs/keyring')
          if (account !== undefined) {
            return new AsyncEntry(service, account).getPassword()
          }
          const [credential] = await findCredentialsAsync(service)
          return credential?.password
        },
      }).pipe(
        Effect.map((password) =>
          password === undefined || password === null
            ? null
            : Redacted.make(password)
        )
      ),
  })
}

// WARN: Only macOS keeps these apps' passwords in a keychain @napi-rs/keyring reads; a refused read is `withheld`, any other failure finds nothing.
export const keychainUnlock = (
  keychain: Keychain['Service'],
  item: KeychainItem
) =>
  process.platform === 'darwin'
    ? keychain.read(item).pipe(
        Effect.map((password): Unlocked =>
          password ? { password, withheld: false } : NOTHING_UNLOCKED
        ),
        Effect.catchTags({
          KeychainDenied: () =>
            Effect.succeed<Unlocked>({ ...NOTHING_UNLOCKED, withheld: true }),
          KeychainFailed: () => Effect.succeed(NOTHING_UNLOCKED),
        })
      )
    : Effect.succeed(NOTHING_UNLOCKED)
