import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { Icon } from './icon'
import { Text } from './text'
import { space, useTheme } from './theme'

export const LEADING_WIDTH = 36

interface ListRowProps {
  accessibilityLabel?: string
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
  value?: string
}

export const ListRow = ({
  accessibilityLabel,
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
  value,
}: ListRowProps) => {
  const { colors } = useTheme()

  return (
    <Pressable
      // WARN(engine): A grouped row hides its accessory from VoiceOver, so a static row with a control or status leaves its parts reachable instead.
      accessible={!!onPress || !accessory}
      accessibilityLabel={
        accessibilityLabel ??
        [title, subtitle, value].filter(Boolean).join(', ')
      }
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed && onPress ? colors.accent : 'transparent',
        flexDirection: 'row',
        gap: space(3),
        minHeight: subtitle || badge ? 64 : 52,
        paddingHorizontal: space(4),
        paddingVertical: space(2.5),
      })}
    >
      {leading ? (
        <View style={{ alignItems: 'center', width: LEADING_WIDTH }}>
          {leading}
        </View>
      ) : null}
      <View
        style={{
          flex: value ? undefined : 1,
          flexShrink: value ? 0 : 1,
          gap: 2,
        }}
      >
        <Text numberOfLines={value ? 1 : 2} size="base" weight="medium">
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
      {value ? (
        <Text
          ellipsizeMode={monoSubtitle ? 'middle' : 'tail'}
          mono={monoSubtitle}
          numberOfLines={1}
          numeric
          size="sm"
          style={{ flex: 1, textAlign: 'right' }}
          tone="mutedForeground"
        >
          {value}
        </Text>
      ) : null}
      {accessory}
      {chevron ? (
        <Icon name="chevron.forward" size={12} tone="mutedForeground" />
      ) : null}
      {separated ? (
        <View
          style={{
            backgroundColor: colors.border,
            bottom: 0,
            height: StyleSheet.hairlineWidth,
            left: leading ? space(4) + LEADING_WIDTH + space(3) : space(4),
            position: 'absolute',
            right: 0,
          }}
        />
      ) : null}
    </Pressable>
  )
}
