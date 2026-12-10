import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { Icon } from '~/ui/icon'
import { Pinwheel } from '~/ui/logo'
import { Text } from '~/ui/text'
import { fonts, radius, space, textSizes, useTheme } from '~/ui/theme'

export const ToolCard = ({
  children,
  icon,
  running,
  title,
}: {
  children?: ReactNode
  icon: Parameters<typeof Icon>[0]['name']
  running?: boolean
  title: string
}) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        backgroundColor: colors.background,
        borderColor: colors.border,
        borderRadius: radius['2xl'],
        borderWidth: StyleSheet.hairlineWidth,
        gap: space(3),
        padding: space(3),
      }}
    >
      <View
        style={{ alignItems: 'center', flexDirection: 'row', gap: space(2) }}
      >
        <Icon name={icon} size={14} tone="mutedForeground" />
        <Text
          numberOfLines={1}
          size="xs"
          style={{ flex: 1 }}
          tone="mutedForeground"
          weight="medium"
        >
          {title}
        </Text>
        {running ? <Pinwheel size={16} /> : null}
      </View>
      {children}
    </View>
  )
}

export const Statement = ({ text }: { text: string }) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        backgroundColor: colors.body,
        borderRadius: radius.md,
        padding: space(3),
      }}
    >
      <Text
        selectable
        style={{ ...textSizes.xs, fontFamily: fonts.mono }}
        tone="foreground"
      >
        {text}
      </Text>
    </View>
  )
}
