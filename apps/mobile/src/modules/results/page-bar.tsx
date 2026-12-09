import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Glass } from '~/ui/glass'
import { GlassIconButton } from '~/ui/glass-icon-button'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

interface PageBarProps {
  hasNext: boolean
  label: string
  onNext: () => void
  onPrevious: () => void
  page: number
}

export const PAGE_BAR_HEIGHT = 72

export const PageBar = ({
  hasNext,
  label,
  onNext,
  onPrevious,
  page,
}: PageBarProps) => {
  const insets = useSafeAreaInsets()

  return (
    <View
      pointerEvents="box-none"
      style={{
        alignItems: 'center',
        bottom: insets.bottom,
        left: 0,
        padding: space(3),
        position: 'absolute',
        right: 0,
      }}
    >
      <Glass
        radius="full"
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: space(3),
          padding: space(1.5),
        }}
      >
        <GlassIconButton
          disabled={page === 0}
          icon="chevron.left"
          label="Previous page"
          onPress={onPrevious}
        />
        <Text size="sm" weight="medium">
          {label}
        </Text>
        <GlassIconButton
          disabled={!hasNext}
          icon="chevron.right"
          label="Next page"
          onPress={onNext}
        />
      </Glass>
    </View>
  )
}
