import { toError } from '@tamery/shared/utils'
import { Context, Effect, Layer, Redacted } from 'effect'

import { KeychainDenied, KeychainFailed } from './errors'
import type { Unlocked } from './local-database'
import { NOTHING_UNLOCKED } from './local-database'

const DENIED = /^Platform failure/u

export class Keychain extends Context.Service<
  Keychain,
  {
    password: (query: {
      account?: string
      service: string
    }) => Effect.Effect<Unlocked>
  }
>()('connection/Keychain') {
  static readonly layer = Layer.succeed(this, {
    password: Effect.fn(function* password({
      account,
      service,
    }: {
      account?: string
      service: string
    }) {
      if (process.platform !== 'darwin') {
        return NOTHING_UNLOCKED
      }
      return yield* Effect.tryPromise({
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
        Effect.map((secret): Unlocked => ({
          password: Redacted.make(secret ?? ''),
          withheld: false,
        })),
        Effect.catchTags({
          KeychainDenied: () =>
            Effect.succeed<Unlocked>({
              password: Redacted.make(''),
              withheld: true,
            }),
          KeychainFailed: () => Effect.succeed(NOTHING_UNLOCKED),
        })
      )
    }),
  })
}
