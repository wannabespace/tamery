import { Effect } from 'effect'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import error from './error.mp3'
import notification from './notification.mp3'
import success from './success.mp3'
import warning from './warning.mp3'

const SOUNDS = { error, notification, success, warning }

export const chatSoundsValue = createWebStorageValue({
  defaultValue: true,
  key: 'chat-sounds',
  schema: z.boolean(),
  type: 'localStorage',
})

const isUserLooking = () => document.hasFocus()

// WARN(race): A focused window claims the speaker first, so its silence wins over a background window ending the same turn.
const LOOKING_WINDOW_HEAD_START = '150 millis'

// WARN(race): Held past the sound, so another window ending the same turn a beat later finds it taken and stays silent.
const SPEAKER_HOLD = '1500 millis'

let audioContext: AudioContext | null = null

const getAudioContext = () => {
  audioContext ??= new AudioContext()
  return audioContext
}

const UNLOCK_EVENTS = ['pointerdown', 'keydown'] as const

// WARN(engine): WebKit and Chromium start an AudioContext only inside a user gesture; once running it plays from stream callbacks.
const unlockAudio = () => {
  void getAudioContext().resume()
}

export const unlockChatSoundsOnGesture = () => {
  for (const type of UNLOCK_EVENTS) {
    window.addEventListener(type, unlockAudio, true)
  }
}

const claimSpeaker = Effect.acquireRelease(
  Effect.callback<(() => void) | null>((resume) => {
    void navigator.locks.request(
      'chat-sound',
      { ifAvailable: true },
      (lock) => {
        if (!lock) {
          resume(Effect.succeed(null))
          return
        }
        const held = Promise.withResolvers<null>()
        resume(Effect.succeed(() => held.resolve(null)))
        return held.promise
      }
    )
  }),
  (release) => Effect.sync(() => release?.())
)

const sound = Effect.fn(function* sound(name: keyof typeof SOUNDS) {
  const context = getAudioContext()
  if (context.state !== 'running') {
    return yield* Effect.logWarning(
      'Chat sounds start after the first click or key press in this tab'
    )
  }
  const data = yield* Effect.tryPromise(() =>
    fetch(SOUNDS[name]).then((response) => response.arrayBuffer())
  )
  const source = context.createBufferSource()
  source.buffer = yield* Effect.tryPromise(() => context.decodeAudioData(data))
  source.connect(context.destination)
  source.start()
})

export const playChatSound = Effect.fn(
  function* playChatSound(name: keyof typeof SOUNDS) {
    if (!chatSoundsValue.get()) {
      return
    }
    const isLooking = isUserLooking()
    if (!isLooking) {
      yield* Effect.sleep(LOOKING_WINDOW_HEAD_START)
    }
    if (!(yield* claimSpeaker)) {
      return
    }
    if (!isLooking) {
      yield* sound(name)
    }
    yield* Effect.sleep(SPEAKER_HOLD)
  },
  Effect.scoped,
  Effect.catchCause((cause) => Effect.logWarning('Chat sound failed', cause))
)
