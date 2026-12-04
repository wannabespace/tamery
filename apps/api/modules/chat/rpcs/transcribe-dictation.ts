import { DICTATION } from '@tamery/ai/limits'
import { DictationNotSupported } from '@tamery/shared/errors/chat'
import { BadRequest, InternalError } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import {
  AiPermissions,
  PaidAi,
  RequiredPermission,
} from '../../../rpc/middleware'

const WAV_HEADER_BYTES = 44

const MAX_AUDIO_BYTES =
  WAV_HEADER_BYTES + DICTATION.sampleRate * 2 * (DICTATION.seconds + 1)

export const TranscribeDictation = Rpc.make('TranscribeDictation', {
  defect: RpcDefect,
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
