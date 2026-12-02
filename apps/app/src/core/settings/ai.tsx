import { enabledKeyKinds, useAiProviders } from '~/core/user/ai-providers'
import { AiCredits } from '~/modules/account/ai-credits'

import { ProvidersSettings } from './ai-providers'
import { ChatCompaction } from './chat-compaction'
import { DictationModel } from './dictation-model'

export const AiSettings = () => {
  const { aiProviders } = useAiProviders()

  return (
    <>
      <ProvidersSettings />
      <ChatCompaction />
      <DictationModel providers={enabledKeyKinds(aiProviders)} />
      <AiCredits />
    </>
  )
}
