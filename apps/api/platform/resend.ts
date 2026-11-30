import { Context, Effect, Layer, Redacted } from 'effect'
import { Resend as ResendClient } from 'resend'

import { ApiConfig } from './config'

export class Resend extends Context.Service<Resend, ResendClient | null>()(
  'platform/Resend'
) {
  static readonly layer = Layer.effect(
    this,
    ApiConfig.pipe(
      Effect.map(({ RESEND_API_KEY }) =>
        RESEND_API_KEY ? new ResendClient(Redacted.value(RESEND_API_KEY)) : null
      )
    )
  )
}
