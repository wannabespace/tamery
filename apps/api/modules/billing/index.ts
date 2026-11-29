import { Layer } from 'effect'

import { AiKeys } from './ai-key'
import { AiUsage } from './ai-usage'
import { Credits } from './credits'
import { Subscriptions } from './subscription'
import { Usage } from './usage'

export { AiKeys } from './ai-key'
export type { AiPayer } from './ai-key'
export { AiUsage } from './ai-usage'
export { Credits } from './credits'
export { billingErrors, PAID_CALLS_BUSY_MESSAGE } from './errors'
export { Subscriptions } from './subscription'
export type { Subscription } from './subscription'
export { Usage } from './usage'

export const billingLayer = Usage.layer.pipe(
  Layer.provideMerge(AiKeys.layer),
  Layer.provideMerge(AiUsage.layer),
  Layer.provideMerge(Credits.layer),
  Layer.provideMerge(Subscriptions.layer)
)
