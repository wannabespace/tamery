import type { Effect } from 'effect'
import { Context } from 'effect'

import type { KeychainFailed } from './errors'

export class Keychain extends Context.Service<
  Keychain,
  {
    readonly get: (key: string) => Effect.Effect<string | null, KeychainFailed>
    readonly remove: (key: string) => Effect.Effect<void, KeychainFailed>
    readonly set: (
      key: string,
      value: string
    ) => Effect.Effect<void, KeychainFailed>
  }
>()('mobile/Keychain') {}
