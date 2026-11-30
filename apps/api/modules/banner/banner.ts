import { SUBSCRIPTION_PAST_DUE_MESSAGE } from '@tamery/shared/constants'
import { Context, Effect, Layer, Schema } from 'effect'

import { Subscriptions } from '~/modules/billing'
import { ApiConfig } from '~/platform/config'

export const bannerItems = Schema.mutable(
  Schema.Array(
    Schema.Struct({
      dismissible: Schema.Boolean,
      text: Schema.String,
      type: Schema.Literals(['info', 'warning', 'error', 'success']),
    })
  )
)

const make = Effect.gen(function* makeBanner() {
  const subscriptions = yield* Subscriptions
  const { BANNER_TEXT } = yield* ApiConfig

  return {
    get: Effect.fn(function* get({
      isAppOutdated,
      userId,
    }: {
      isAppOutdated: boolean
      userId: string | null
    }) {
      const subscription = userId ? yield* subscriptions.get(userId) : null

      const items: typeof bannerItems.Type = []

      if (
        subscription?.status === 'past_due' &&
        subscription.userId === userId
      ) {
        items.push({
          dismissible: false,
          text: SUBSCRIPTION_PAST_DUE_MESSAGE,
          type: 'error',
        })
      }

      if (BANNER_TEXT) {
        items.push({
          dismissible: false,
          text: BANNER_TEXT,
          type: 'info',
        })
      }

      if (isAppOutdated) {
        items.push({
          dismissible: true,
          text: `You are using an outdated version of the desktop app. Please download the latest version from tamery.app/download`,
          type: 'warning',
        })
      }

      items.push({
        dismissible: true,
        text: 'Conar is now Tamery! New name, even better app - thanks for being part of the journey!',
        type: 'info',
      })

      return items
    }),
  }
})

export class Banner extends Context.Service<
  Banner,
  Effect.Success<typeof make>
>()('banner/Banner') {
  static readonly layer = Layer.effect(this, make)
}
