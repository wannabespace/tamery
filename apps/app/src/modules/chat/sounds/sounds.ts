import type { AppMessagePart, AppUIMessage } from '@tamery/ai/message'
import { awaitsUser } from '@tamery/ai/message'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { noop } from '@tamery/shared/utils'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { getTurnEnd } from '../chat-links/chat-status'
import { approvalModeValue } from '../stores'
import error from './error.wav'
import notification from './notification.wav'
import success from './success.wav'
import warning from './warning.wav'

const SOUNDS = { error, notification, success, warning }

export const chatSoundsValue = createWebStorageValue({
  defaultValue: true,
  key: 'chat-sounds',
  schema: z.boolean(),
  type: 'localStorage',
})

export const playChatSound = (sound: keyof typeof SOUNDS) => {
  if (chatSoundsValue.get()) {
    new Audio(SOUNDS[sound]).play().catch(noop)
  }
}

// WARN(contract): In Auto the judge settles a change, so a plain `execute` stays silent, even one the judge cannot rate that then waits for Run.
const waitsForRun = (part: AppMessagePart) =>
  part.type !== 'tool-execute' ||
  approvalModeValue.get() === 'ask' ||
  safeStorage.names(part.input?.statement ?? '').length > 0

const turnSound = (turn: {
  isAbort: boolean
  isError: boolean
  message: AppUIMessage
}) => {
  const ended = getTurnEnd(turn)
  if (ended === 'done') {
    return 'success'
  }
  if (ended === 'failed') {
    return 'error'
  }
  const waiting =
    ended === 'waiting' ? turn.message.parts.filter(awaitsUser) : []
  if (waiting.some(({ type }) => type === 'tool-ask_user')) {
    return 'notification'
  }
  return waiting.some(waitsForRun) ? 'warning' : null
}

export const playTurnSound = (turn: Parameters<typeof turnSound>[0]) => {
  const sound = turnSound(turn)
  if (sound) {
    playChatSound(sound)
  }
}
