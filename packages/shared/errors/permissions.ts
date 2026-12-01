import { error } from '@orpc/contract'

export class Forbidden extends error('FORBIDDEN') {
  static readonly status = 403

  constructor() {
    super({
      message:
        'To use this feature, a subscription is required. Please subscribe to a Pro plan to continue.',
    })
  }
}
