import { ScrollView } from 'react-native'
import type { ScrollViewProps } from 'react-native'

import { useTheme } from './theme'

export const Screen = ({
  contentContainerStyle,
  style,
  ...props
}: ScrollViewProps) => {
  const { colors } = useTheme()

  return (
    <ScrollView
      contentContainerStyle={[{ flexGrow: 1 }, contentContainerStyle]}
      contentInsetAdjustmentBehavior="automatic"
      style={[{ backgroundColor: colors.body }, style]}
      {...props}
    />
  )
}
