import { createStore } from 'seitu'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'

export const appStore = createStore({
  isOnline: window.navigator.onLine,
  isSubscriptionDialogOpen: false,
  upgradeHint: null as string | null,
})

const updateOnline = () => {
  appStore.set(
    (state) =>
      ({ ...state, isOnline: window.navigator.onLine }) satisfies typeof state
  )
}

window.addEventListener('online', () => updateOnline())
window.addEventListener('offline', () => updateOnline())

export const useIsOnline = () =>
  useSubscription(appStore, { selector: (state) => state.isOnline })

export const setIsSubscriptionDialogOpen = (
  isOpen: boolean,
  hint: string | null = null
) => {
  if (isOpen) {
    posthog.capture('subscription_dialog_opened', { hint })
  }
  appStore.set(
    (state) =>
      ({
        ...state,
        isSubscriptionDialogOpen: isOpen,
        upgradeHint: isOpen ? hint : state.upgradeHint,
      }) satisfies typeof state
  )
}
