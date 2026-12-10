import type { SymbolViewProps } from 'expo-symbols'
import { View } from 'react-native'

import { FadeUp } from './fade-up'
import { GlassButton } from './glass-button'
import { Icon } from './icon'
import { Text } from './text'
import { space } from './theme'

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
}: EmptyStateProps) => (
  <FadeUp
    style={{
      alignItems: 'center',
      flex: 1,
      gap: space(1),
      justifyContent: 'center',
      paddingBottom: space(24),
      paddingHorizontal: space(8),
      paddingTop: space(16),
    }}
  >
    <View style={{ marginBottom: space(3) }}>
      <Icon name={icon} size={32} tone="mutedForeground" />
    </View>
    <Text
      accessibilityRole="header"
      size="base"
      style={{ textAlign: 'center' }}
      weight="semibold"
    >
      {title}
    </Text>
    <Text
      numberOfLines={8}
      size="sm"
      style={{ maxWidth: 280, textAlign: 'center' }}
      tone="mutedForeground"
    >
      {description}
    </Text>
    {action ? (
      <View style={{ marginTop: space(5) }}>
        <GlassButton
          compact
          label={action.label}
          onPress={() => action.onPress()}
          prominent
        />
      </View>
    ) : null}
  </FadeUp>
)
