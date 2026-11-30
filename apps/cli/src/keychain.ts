import type { Cause } from 'effect'
import { Context, Effect, Layer } from 'effect'

import { KeychainRefused } from './errors'

const KEYCHAIN_ITEM = { name: 'machine-key', service: 'app.tamery.cli' }

export class Keychain extends Context.Service<
  Keychain,
  {
    readonly get: Effect.Effect<string | null, Cause.UnknownError>
    readonly remove: Effect.Effect<void>
    readonly set: (value: string) => Effect.Effect<void, KeychainRefused>
  }
>()('cli/Keychain') {
  static readonly layer = Layer.succeed(this, {
    get: Effect.tryPromise(() => Bun.secrets.get(KEYCHAIN_ITEM)),
    remove: Effect.tryPromise(() => Bun.secrets.delete(KEYCHAIN_ITEM)).pipe(
      Effect.ignore
    ),
    set: (value) =>
      Effect.tryPromise({
        catch: () => new KeychainRefused(),
        try: () => Bun.secrets.set({ ...KEYCHAIN_ITEM, value }),
      }),
  })
}
