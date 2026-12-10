import { router } from 'expo-router'
import { ScrollView, Share, useWindowDimensions, View } from 'react-native'
import { createStore } from 'seitu'
import { useSubscription } from 'seitu/react'

import type { Cell } from '~/core/browse/cell'
import { GlassButton } from '~/ui/glass-button'
import { Text } from '~/ui/text'
import { fonts, space, textSizes } from '~/ui/theme'

interface CellSelection {
  cell: Cell
  column: string
}

const KIND_LABELS = {
  binary: 'Binary',
  json: 'JSON',
  null: 'NULL',
  text: 'Text',
}

const shownCell = createStore<CellSelection | null>(null)

export const openCell = (selection: CellSelection) => {
  shownCell.set(selection)
  router.push('/cell')
}

export const CellSheet = () => {
  const selection = useSubscription(shownCell)
  const { height } = useWindowDimensions()
  if (!selection) {
    return null
  }
  const { cell, column } = selection
  const isNull = cell.kind === 'null'

  return (
    <View
      collapsable={false}
      style={{
        gap: space(4),
        paddingBottom: space(5),
        paddingHorizontal: space(5),
        paddingTop: space(6),
      }}
    >
      <View
        style={{ alignItems: 'baseline', flexDirection: 'row', gap: space(3) }}
      >
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          size="lg"
          style={{ flex: 1 }}
          weight="semibold"
        >
          {column}
        </Text>
        <Text size="xs" tone="mutedForeground">
          {KIND_LABELS[cell.kind]}
        </Text>
      </View>
      <ScrollView style={{ flexGrow: 0, maxHeight: height * 0.55 }}>
        <Text
          selectable
          style={
            cell.kind === 'text'
              ? { ...textSizes.base, fontFamily: fonts.regular }
              : { ...textSizes.sm, fontFamily: fonts.mono }
          }
          tone={isNull ? 'mutedForeground' : 'foreground'}
        >
          {cell.text}
        </Text>
      </ScrollView>
      <GlassButton
        disabled={isNull}
        label="Share"
        onPress={() => {
          void Share.share({ message: cell.text })
        }}
      />
    </View>
  )
}
