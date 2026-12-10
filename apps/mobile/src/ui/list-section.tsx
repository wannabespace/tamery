import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { Text } from './text'
import { radius, space, useTheme } from './theme'

interface ListSectionProps {
  children: ReactNode
  footer?: string
  title?: string
}

export const ListSection = ({ children, footer, title }: ListSectionProps) => {
  const { colors } = useTheme()

  return (
    <View style={{ gap: space(2) }}>
      {title ? (
        <Text
          size="2xs"
          style={{
            letterSpacing: 0.8,
            paddingHorizontal: space(4),
            textTransform: 'uppercase',
          }}
          tone="mutedForeground"
          weight="semibold"
        >
          {title}
        </Text>
      ) : null}
      <View
        style={{
          backgroundColor: colors.background,
          borderColor: colors.border,
          borderRadius: radius['2xl'],
          borderWidth: StyleSheet.hairlineWidth,
          overflow: 'hidden',
        }}
      >
        {children}
      </View>
      {footer ? (
        <Text
          size="xs"
          style={{ paddingHorizontal: space(4) }}
          tone="mutedForeground"
        >
          {footer}
        </Text>
      ) : null}
    </View>
  )
}
