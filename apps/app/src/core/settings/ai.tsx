import { useAiProviders } from '~/core/user/ai-providers'
import { AiCredits } from '~/modules/account/ai-credits'

import { ProvidersSettings } from './ai-providers'
import { ChatCompaction } from './chat-compaction'

export const AiSettings = () => {
  const { isLoading } = useAiProviders()

  if (isLoading) {
    return null
  }

  return (
    <>
      <ProvidersSettings />
      <ChatCompaction />
      <AiCredits />
    </>
  )
}
