import type { Effect } from 'effect'
import { Context } from 'effect'

import type { KeychainLocked } from './errors'

export class Keychain extends Context.Service<
  Keychain,
  {
    readonly get: (key: string) => Effect.Effect<string | null, KeychainLocked>
    readonly remove: (key: string) => Effect.Effect<void, KeychainLocked>
    readonly set: (
      key: string,
      value: string
    ) => Effect.Effect<void, KeychainLocked>
  }
>()('mobile/Keychain') {}
