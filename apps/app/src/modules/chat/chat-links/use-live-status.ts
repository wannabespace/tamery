import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { useSyncExternalStore } from 'react'

// WARN(engine): The SDK reports status changes only through this private callback; read it nowhere else, a minor release may rename it.
export const onStatusChange = (
  chat: Chat<AppUIMessage>,
  listener: () => void
) => chat['~registerStatusCallback'](listener)

export const useLiveStatus = (chat: Chat<AppUIMessage>) =>
  useSyncExternalStore(chat['~registerStatusCallback'], () => chat.status)
