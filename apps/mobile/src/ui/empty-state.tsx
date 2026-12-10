import type { SymbolViewProps } from 'expo-symbols'
import { StyleSheet, View } from 'react-native'

import { FadeUp } from './fade-up'
import { GlassButton } from './glass-button'
import { Icon } from './icon'
import { Logo } from './logo'
import { Text } from './text'
import { radius, space, useTheme } from './theme'

interface EmptyStateProps {
  action?: { label: string; onPress: () => void }
  description: string
  icon: SymbolViewProps['name']
  title: string
}

const TILE = 88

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
          height: 220,
          justifyContent: 'center',
          marginBottom: space(2),
          width: 220,
        }}
      >
        <View style={{ opacity: 0.1, position: 'absolute' }}>
          <Logo color={colors.foreground} size={220} variant="mono" />
        </View>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: colors.input,
            borderColor: colors.border,
            borderRadius: radius['3xl'],
            borderWidth: StyleSheet.hairlineWidth,
            height: TILE,
            justifyContent: 'center',
            shadowColor: colors.primary,
            shadowOffset: { height: 10, width: 0 },
            shadowOpacity: 0.18,
            shadowRadius: 24,
            width: TILE,
          }}
        >
          <Icon name={icon} size={34} tone="primary" />
        </View>
      </View>
      <Text size="xl" style={{ textAlign: 'center' }} weight="bold">
        {title}
      </Text>
      <Text
        size="base"
        style={{ maxWidth: 300, textAlign: 'center' }}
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
