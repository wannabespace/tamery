import { enabledKeyKinds, useAiProviders } from '~/core/user/ai-providers'
import { AiCredits } from '~/modules/account/ai-credits'

import { ProvidersSettings } from './ai-providers'
import { ChatCompaction } from './chat-compaction'
import { DictationModel } from './dictation-model'
import { McpServersSettings } from './mcp-servers'

export const AiSettings = () => {
  const { aiProviders, isLoading } = useAiProviders()

  if (isLoading) {
    return null
  }

  return (
    <>
      <ProvidersSettings />
      <McpServersSettings />
      <ChatCompaction />
      <DictationModel providers={enabledKeyKinds(aiProviders)} />
      <AiCredits />
    </>
  )
}
