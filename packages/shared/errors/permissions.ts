import { Schema } from 'effect'

export class MissingPermission extends Schema.TaggedError<MissingPermission>()(
  'MissingPermission',
  { message: Schema.String }
) {
  static readonly status = 403

  static of(path: string) {
    return new MissingPermission({
      message:
        path === 'ai.chat.use'
          ? 'To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI.'
          : 'To use this feature, a subscription is required. Please subscribe to a Pro plan to continue.',
    })
  }
}
