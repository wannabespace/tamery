import { createStore } from 'seitu'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/lib/posthog'

export const appStore = createStore({
  isOnline: window.navigator.onLine,
  isSubscriptionDialogOpen: false,
  offerAiProvider: false,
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
  hint: string | null = null,
  { offerAiProvider = false } = {}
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
        offerAiProvider: isOpen ? offerAiProvider : state.offerAiProvider,
      }) satisfies typeof state
  )
}
