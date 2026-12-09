import { Layer } from 'effect'

import { AiProviders } from './ai-providers'
import { AiUsage } from './ai-usage'
import { Credits } from './credits'
import { Subscriptions } from './subscription'
import { Usage } from './usage'

export { isTamery } from './ai-payer'
export type { AiPayer } from './ai-payer'
export { AiProviders, getAiKey } from './ai-providers'
export type { AiProviderRow } from './ai-providers'
export { AiUsage } from './ai-usage'
export { Credits } from './credits'
export { underLock } from './lock'
export { Subscriptions } from './subscription'
export type { Subscription } from './subscription'
export { Usage } from './usage'

export const billingLayer = Usage.layer.pipe(
  Layer.provideMerge(AiProviders.layer),
  Layer.provideMerge(AiUsage.layer),
  Layer.provideMerge(Credits.layer),
  Layer.provideMerge(Subscriptions.layer)
)
