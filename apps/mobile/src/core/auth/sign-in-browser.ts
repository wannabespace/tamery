import type { Effect } from 'effect'
import { Context } from 'effect'

export class SignInBrowser extends Context.Service<
  SignInBrowser,
  {
    readonly dismiss: Effect.Effect<void>
    readonly open: (url: string) => Effect.Effect<void>
  }
>()('mobile/SignInBrowser') {}
