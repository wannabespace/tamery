import { AUTO_MODEL } from '@tamery/ai/models/settings'
import { modelGroups, SORTS, CHAT_MODEL_SORTS } from '@tamery/chat/model-sort'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { View } from 'react-native'
import { useSubscription } from 'seitu/react'

import { capture } from '~/core/chat/capture'
import { chatModelsQuery } from '~/core/chat/queries'
import {
  approvalMode,
  chatModel,
  chatModelOptions,
  chatModelSort,
} from '~/core/chat/stores'
import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'
import { ListSection } from '~/ui/list-section'
import { Pinwheel } from '~/ui/logo'
import { Press } from '~/ui/press'
import { Screen } from '~/ui/screen'
import { Text } from '~/ui/text'
import { radius, space, useTheme } from '~/ui/theme'

const MODES = {
  ask: { description: 'Every change waits for your Run', label: 'Ask' },
  auto: {
    description: 'Safe changes run on their own, risky ones wait for you',
    label: 'Auto',
  },
} as const

const EFFORT_LABELS = {
  high: 'High',
  low: 'Low',
  max: 'Max',
  medium: 'Medium',
  xhigh: 'Extra high',
} as const

const Segment = ({
  onPress,
  selected,
  label,
}: {
  label: string
  onPress: () => void
  selected: boolean
}) => {
  const { colors, tint } = useTheme()

  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={space(1)}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: selected ? tint('foreground', 0.1) : colors.accent,
        borderRadius: radius.full,
        justifyContent: 'center',
        minHeight: 36,
        paddingHorizontal: space(3.5),
      }}
    >
      <Text
        size="sm"
        tone={selected ? 'foreground' : 'mutedForeground'}
        weight="medium"
      >
        {label}
      </Text>
    </Press>
  )
}

export const ModelScreen = () => {
  const { data, isError, isLoading } = useQuery(chatModelsQuery)
  const picked = useSubscription(chatModel)
  const mode = useSubscription(approvalMode)
  const sort = useSubscription(chatModelSort)
  const options = useSubscription(chatModelOptions)
  const models = data?.models.filter(({ available }) => available) ?? []
  const current = models.find(({ series }) => series === picked)

  const choose = (series: string) => {
    if (series !== picked) {
      capture('ai_chat_model_changed', { series })
    }
    chatModel.set(series)
  }

  return (
    <Screen contentContainerStyle={{ gap: space(5), padding: space(4) }}>
      <ListSection title="Changes to your data">
        {(Object.keys(MODES) as (keyof typeof MODES)[]).map((key, index) => (
          <ListRow
            accessory={
              mode === key ? (
                <Icon name="checkmark" size={18} tone="primary" />
              ) : null
            }
            key={key}
            onPress={() => {
              if (key !== mode) {
                capture('ai_chat_approval_mode_changed', { mode: key })
              }
              approvalMode.set(key)
            }}
            separated={index < 1}
            subtitle={MODES[key].description}
            title={MODES[key].label}
          />
        ))}
      </ListSection>
      <ListSection title="Model">
        <ListRow
          accessory={
            picked === AUTO_MODEL ? (
              <Icon name="checkmark" size={18} tone="primary" />
            ) : null
          }
          onPress={() => choose(AUTO_MODEL)}
          separated={models.length > 0}
          subtitle="Tamery picks the model for each question"
          title="Auto"
        />
        {isLoading ? (
          <View style={{ alignItems: 'center', padding: space(4) }}>
            <Pinwheel size={24} />
          </View>
        ) : null}
        {isError ? (
          <Text size="sm" style={{ padding: space(4) }} tone="mutedForeground">
            Couldn’t load the models
          </Text>
        ) : null}
      </ListSection>
      {current && current.efforts.length > 1 ? (
        <ListSection title="Effort">
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: space(2),
              padding: space(3),
            }}
          >
            {current.efforts.map((effort) => (
              <Segment
                key={effort}
                label={EFFORT_LABELS[effort]}
                onPress={() => {
                  capture('ai_chat_model_option_changed', { option: 'effort' })
                  chatModelOptions.set((all) => ({
                    ...all,
                    [current.series]: { ...all[current.series], effort },
                  }))
                }}
                selected={
                  (options[current.series]?.effort ?? current.defaultEffort) ===
                  effort
                }
              />
            ))}
          </View>
        </ListSection>
      ) : null}
      {models.length > 0 ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              gap: space(2),
              paddingHorizontal: space(1),
            }}
          >
            {CHAT_MODEL_SORTS.map((key) => (
              <Segment
                key={key}
                label={SORTS[key].label}
                onPress={() => {
                  capture('ai_chat_model_sort_changed', { sort: key })
                  chatModelSort.set(key)
                }}
                selected={sort === key}
              />
            ))}
          </View>
          {modelGroups(models, sort)
            .filter(({ list }) => list.length > 0)
            .map((group) => (
              <ListSection key={group.key} title={group.heading}>
                {group.list.map((model, index) => (
                  <ListRow
                    accessory={
                      model.series === picked ? (
                        <Icon name="checkmark" size={18} tone="primary" />
                      ) : null
                    }
                    key={model.series}
                    onPress={() => {
                      choose(model.series)
                      router.back()
                    }}
                    separated={index < group.list.length - 1}
                    subtitle={model.provider}
                    title={model.name}
                  />
                ))}
              </ListSection>
            ))}
        </>
      ) : null}
    </Screen>
  )
}
