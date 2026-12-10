import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { Icon } from '~/ui/icon'
import { Text } from '~/ui/text'
import { radius, space, useTheme } from '~/ui/theme'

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
        borderWidth: 1,
        gap: space(3),
        padding: space(3),
      }}
    >
      <View
        style={{ alignItems: 'center', flexDirection: 'row', gap: space(2) }}
      >
        <Icon name={icon} size={16} tone="mutedForeground" />
        <Text
          size="sm"
          style={{ flex: 1 }}
          tone="mutedForeground"
          weight="medium"
        >
          {title}
        </Text>
        {running ? <ActivityIndicator /> : null}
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
        backgroundColor: colors.muted,
        borderRadius: radius.xl,
        padding: space(3),
      }}
    >
      <Text selectable size="xs" style={{ fontFamily: 'Menlo' }}>
        {text}
      </Text>
    </View>
  )
}
