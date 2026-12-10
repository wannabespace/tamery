import { hasOwnAiProvider } from '@tamery/chat/access'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'

import { capture } from '~/core/chat/capture'
import {
  aiProvidersQuery,
  chatCostQuery,
  creditsQuery,
} from '~/core/chat/queries'
import { env } from '~/core/env'
import { GlassButton } from '~/ui/glass-button'
import { ListRow } from '~/ui/list-row'
import { ListSection } from '~/ui/list-section'
import { Screen } from '~/ui/screen'
import { StatusPill } from '~/ui/status-pill'
import { space } from '~/ui/theme'

const money = (usd: number) =>
  usd > 0 && usd < 0.01 ? '< $0.01' : `$${usd.toFixed(2)}`

const show = <T,>(
  query: { data: T | undefined; isError: boolean },
  format: (value: T) => string
) => {
  if (query.isError) {
    return 'Couldn’t load'
  }
  return query.data === undefined ? '…' : format(query.data)
}

const STATUS_LABELS = {
  invalid: 'Key stopped working',
  limited: 'Hit its limit',
  'needs-plan': 'Needs a plan',
  unavailable: 'Didn’t answer',
} as const

export const UsageScreen = () => {
  const { chatId } = useLocalSearchParams<{ chatId: string }>()
  const cost = useQuery(chatCostQuery(chatId))
  const credits = useQuery(creditsQuery)
  const { data: providers = [] } = useQuery(aiProvidersQuery)
  const hasOwnKey = hasOwnAiProvider(providers)

  return (
    <Screen contentContainerStyle={{ gap: space(5), padding: space(4) }}>
      <ListSection title="This chat">
        <ListRow
          separated={false}
          title="Spent in this chat"
          value={show(cost, money)}
        />
      </ListSection>
      <ListSection
        footer={
          hasOwnKey
            ? 'Answers from your own AI provider never count toward the included budget or your credits.'
            : undefined
        }
        title="Tamery credits"
      >
        <ListRow
          separated
          title="Included this month"
          value={show(
            credits,
            ({ included }) =>
              `${money(included.spent)} of ${money(included.budget)}`
          )}
        />
        <ListRow
          separated={false}
          title="Credits left"
          value={show(credits, ({ balance }) => money(balance))}
        />
      </ListSection>
      {providers.length > 0 ? (
        <ListSection title="AI providers">
          {providers.map((provider, index) => (
            <ListRow
              badge={
                provider.status ? (
                  <StatusPill
                    label={STATUS_LABELS[provider.status]}
                    tone="warning"
                  />
                ) : (
                  <StatusPill
                    label={provider.enabled ? 'On' : 'Off'}
                    tone={provider.enabled ? 'success' : 'mutedForeground'}
                  />
                )
              }
              key={provider.id}
              separated={index < providers.length - 1}
              subtitle={
                provider.kind === 'tamery' ? 'Tamery credits' : 'Your own key'
              }
              title={
                provider.kind === 'tamery'
                  ? 'Tamery'
                  : (provider.name ?? provider.kind)
              }
            />
          ))}
        </ListSection>
      ) : null}
      <GlassButton
        label="Manage AI providers and credits"
        onPress={() => {
          capture('ai_providers_link_opened', { where: 'usage' })
          void WebBrowser.openBrowserAsync(env.MAIN_URL)
        }}
      />
    </Screen>
  )
}
