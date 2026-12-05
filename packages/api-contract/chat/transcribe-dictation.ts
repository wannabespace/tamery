import { DICTATION } from '@tamery/ai/limits'
import { DictationNotSupported } from '@tamery/shared/errors/chat'
import { BadRequest, InternalError } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { AiPermissions, PaidAi, RequiredPermission } from '../middleware'

const WAV_HEADER_BYTES = 44

const MAX_AUDIO_BYTES =
  WAV_HEADER_BYTES + DICTATION.sampleRate * 2 * (DICTATION.seconds + 1)

export const TranscribeDictation = makeRpc('TranscribeDictation', {
  error: Schema.Union([BadRequest, DictationNotSupported, InternalError]),
  payload: {
    // WARN(engine): Base64 on the wire and no media type, so the handler checks the WAV header.
    audio: Schema.Uint8Array.check(
      Schema.makeFilter((audio) => audio.byteLength <= MAX_AUDIO_BYTES, {
        expected: `a recording of at most ${MAX_AUDIO_BYTES} bytes`,
      })
    ),
  },
  success: Schema.String,
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
