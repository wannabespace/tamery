import { error } from '@orpc/contract'

export class Forbidden extends error('FORBIDDEN') {
  static readonly status = 403

  constructor(path: string) {
    super({
      message:
        path === 'ai.chat.use'
          ? 'To use the AI chat, subscribe to a Pro plan or add your own AI provider key in Settings → AI.'
          : 'To use this feature, a subscription is required. Please subscribe to a Pro plan to continue.',
    })
  }
}
