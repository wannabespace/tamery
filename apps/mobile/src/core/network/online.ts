import { onlineManager } from '@tanstack/react-query'
import { Effect } from 'effect'
import type { NetworkState } from 'expo-network'
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network'

const isReachable = ({ isInternetReachable }: NetworkState) =>
  isInternetReachable !== false

onlineManager.setEventListener((setOnline) => {
  void getNetworkStateAsync().then((state) => setOnline(isReachable(state)))
  const subscription = addNetworkStateListener((state) =>
    setOnline(isReachable(state))
  )
  return () => subscription.remove()
})

export const isOnline = Effect.promise(getNetworkStateAsync).pipe(
  Effect.map(isReachable)
)

export const whenOnline = Effect.callback<undefined>((resume) => {
  if (onlineManager.isOnline()) {
    resume(Effect.succeed(undefined))
    return
  }
  const unsubscribe = onlineManager.subscribe((online) => {
    if (online) {
      resume(Effect.succeed(undefined))
    }
  })
  return Effect.sync(unsubscribe)
})
