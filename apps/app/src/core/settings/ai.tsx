import { useAiKeys } from '~/core/user/ai-key'
import { AiCredits } from '~/modules/account/ai-credits'

import { AiProviders } from './ai-providers'
import { ChatCompaction } from './chat-compaction'
import { DictationModel } from './dictation-model'

export const AiSettings = () => {
  const { aiKeys, isLoading } = useAiKeys()

  if (isLoading) {
    return null
  }

  return (
    <>
      <AiProviders aiKeys={aiKeys} />
      <ChatCompaction />
      <DictationModel
        providers={aiKeys
          .filter(({ enabled }) => enabled)
          .map(({ provider }) => provider)}
      />
      <AiCredits />
    </>
  )
}
