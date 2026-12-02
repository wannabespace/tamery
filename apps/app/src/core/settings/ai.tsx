import { AiCredits } from '~/modules/account/ai-credits'

import { ProvidersSettings } from './ai-providers'
import { ChatCompaction } from './chat-compaction'

export const AiSettings = () => (
  <>
    <ProvidersSettings />
    <ChatCompaction />
    <AiCredits />
  </>
)
