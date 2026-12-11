import { useEffect, useEffectEvent, useRef } from 'react'
import { useSubscription } from 'seitu/react'

import {
  chatModelValue,
  chatProviderPinsValue,
  modelPickedStore,
  modelPickerOpenStore,
} from '../stores'

const getPick = (chatId: string) =>
  `${chatModelValue.get()} ${chatProviderPinsValue.get()[chatId]}`

// WARN(contract): The picked model is shared by every chat, so only a pick made in this chat's own picker counts.
export const useModelSwitch = (chatId: string, onSwitch: () => void) => {
  const isPicking = useSubscription(modelPickerOpenStore(chatId))
  const before = useRef<string | null>(null)
  const switched = useEffectEvent(onSwitch)
  useEffect(() => {
    if (isPicking) {
      before.current = getPick(chatId)
      modelPickedStore(chatId).set(false)
      return
    }
    if (
      before.current !== null &&
      (modelPickedStore(chatId).get() || before.current !== getPick(chatId))
    ) {
      switched()
    }
    before.current = null
  }, [chatId, isPicking])
}
