import type { SymbolViewProps } from 'expo-symbols'
import { View } from 'react-native'

import { FadeUp } from './fade-up'
import { Glass } from './glass'
import { GlassButton } from './glass-button'
import { Icon } from './icon'
import { Text } from './text'
import { space, useTheme } from './theme'

interface EmptyStateProps {
  action?: { label: string; onPress: () => void }
  description: string
  icon: SymbolViewProps['name']
  title: string
}

export const EmptyState = ({
  action,
  description,
  icon,
  title,
}: EmptyStateProps) => {
  const { colors } = useTheme()

  return (
    <FadeUp
      style={{
        alignItems: 'center',
        flex: 1,
        gap: space(2),
        justifyContent: 'center',
        padding: space(8),
        paddingBottom: space(32),
      }}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundImage: `radial-gradient(circle closest-side, ${colors.primary}40, transparent)`,
          height: 200,
          justifyContent: 'center',
          marginBottom: space(2),
          width: 200,
        }}
      >
        <Glass
          radius="3xl"
          style={{
            alignItems: 'center',
            height: 72,
            justifyContent: 'center',
            width: 72,
          }}
        >
          <Icon name={icon} size={30} tone="primary" />
        </Glass>
      </View>
      <Text size="xl" style={{ textAlign: 'center' }} weight="semibold">
        {title}
      </Text>
      <Text
        size="sm"
        style={{ maxWidth: 280, textAlign: 'center' }}
        tone="mutedForeground"
      >
        {description}
      </Text>
      {action ? (
        <View style={{ marginTop: space(3) }}>
          <GlassButton
            label={action.label}
            onPress={() => action.onPress()}
            prominent
          />
        </View>
      ) : null}
    </FadeUp>
  )
}
