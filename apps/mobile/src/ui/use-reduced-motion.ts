import { AccessibilityInfo } from 'react-native'
import { createStore } from 'seitu'
import { useSubscription } from 'seitu/react'

// WARN(race): `null` until iOS answers: a looping animation waits for it instead of starting and stopping.
const reducedMotion = createStore<boolean | null>(null)

void AccessibilityInfo.isReduceMotionEnabled().then((reduced) =>
  reducedMotion.set(reduced)
)
AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) =>
  reducedMotion.set(reduced)
)

export const useReducedMotion = () => useSubscription(reducedMotion)
