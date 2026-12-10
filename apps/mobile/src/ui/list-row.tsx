import * as Haptics from 'expo-haptics'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { Icon } from './icon'
import { Text } from './text'
import { space, useTheme } from './theme'

interface ListRowProps {
  accessory?: ReactNode
  badge?: ReactNode
  chevron?: boolean
  disabled?: boolean
  leading?: ReactNode
  monoSubtitle?: boolean
  onPress?: () => void
  separated?: boolean
  subtitle?: string
  title: string
}

export const ListRow = ({
  accessory,
  badge,
  chevron,
  disabled,
  leading,
  monoSubtitle,
  onPress,
  separated = true,
  subtitle,
  title,
}: ListRowProps) => {
  const { colors } = useTheme()

  return (
    <Pressable
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={disabled || !onPress}
      onPress={() => {
        void Haptics.selectionAsync()
        onPress?.()
      }}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? colors.accent : 'transparent',
        flexDirection: 'row',
        gap: space(3),
        minHeight: 64,
        paddingHorizontal: space(4),
        paddingVertical: space(3),
      })}
    >
      {leading}
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} size="base" weight="semibold">
          {title}
        </Text>
        {subtitle || badge ? (
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: space(2),
            }}
          >
            {subtitle ? (
              <Text
                mono={monoSubtitle}
                numberOfLines={1}
                size="xs"
                style={{ flexShrink: 1 }}
                tone="mutedForeground"
              >
                {subtitle}
              </Text>
            ) : null}
            {badge}
          </View>
        ) : null}
      </View>
      {accessory}
      {chevron ? (
        <Icon name="chevron.right" size={13} tone="mutedForeground" />
      ) : null}
      {separated ? (
        <View
          style={{
            backgroundColor: colors.border,
            bottom: 0,
            height: StyleSheet.hairlineWidth,
            left: leading ? space(4) + 44 + space(3) : space(4),
            position: 'absolute',
            right: 0,
          }}
        />
      ) : null}
    </Pressable>
  )
}
