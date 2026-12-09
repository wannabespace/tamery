import { Effect } from 'effect'
import { getNetworkStateAsync } from 'expo-network'

export const isOnline = Effect.promise(getNetworkStateAsync).pipe(
  Effect.map(({ isInternetReachable }) => isInternetReachable !== false)
)
