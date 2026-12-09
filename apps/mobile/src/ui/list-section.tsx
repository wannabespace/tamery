import type { ReactNode } from 'react'
import { View } from 'react-native'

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
          size="xs"
          style={{ paddingHorizontal: space(4) }}
          tone="mutedForeground"
          weight="medium"
        >
          {title}
        </Text>
      ) : null}
      <View
        style={{
          backgroundColor: colors.background,
          borderRadius: radius['2xl'],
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
