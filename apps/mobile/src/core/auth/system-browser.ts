import { Effect, Layer } from 'effect'
import * as WebBrowser from 'expo-web-browser'

import { SignInBrowser } from './sign-in-browser'

export const SystemBrowser = Layer.succeed(SignInBrowser, {
  dismiss: Effect.sync(() => WebBrowser.dismissAuthSession()),
  open: (url) =>
    Effect.asVoid(
      Effect.promise(() => WebBrowser.openAuthSessionAsync(url, 'tamery://'))
    ),
})
