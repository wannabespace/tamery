import { enabledKeyKinds, useAiProviders } from '~/core/user/ai-providers'
import { AiCredits } from '~/modules/account/ai-credits'

import { ChatCompaction } from './chat-compaction'
import { DictationModel } from './dictation-model'

export const AiSettings = () => {
  const { aiProviders, isLoading } = useAiProviders()

  if (isLoading) {
    return null
  }

  return (
    <>
      <ChatCompaction />
      <DictationModel providers={enabledKeyKinds(aiProviders)} />
      <AiCredits />
    </>
  )
}
