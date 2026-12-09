import { Modal, ScrollView, Share, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { Cell } from '~/core/browse/cell'
import { GlassButton } from '~/ui/glass-button'
import { StatusPill } from '~/ui/status-pill'
import { Text } from '~/ui/text'
import { fonts, radius, space, textSizes, useTheme } from '~/ui/theme'

export interface CellSelection {
  cell: Cell
  column: string
}

interface CellSheetProps {
  onClose: () => void
  open: boolean
  selection: CellSelection | null
}

const KIND_LABELS = {
  binary: 'Binary',
  json: 'JSON',
  null: 'NULL',
  text: 'Text',
}

export const CellSheet = ({ onClose, open, selection }: CellSheetProps) => {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible={open}
    >
      {selection ? (
        <View
          style={{
            backgroundColor: colors.body,
            flex: 1,
            gap: space(4),
            padding: space(5),
            paddingBottom: Math.max(insets.bottom, space(5)),
          }}
        >
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: space(3),
            }}
          >
            <Text
              numberOfLines={1}
              size="lg"
              style={{ flex: 1 }}
              weight="semibold"
            >
              {selection.column}
            </Text>
            <StatusPill
              label={KIND_LABELS[selection.cell.kind]}
              tone={
                selection.cell.kind === 'null' ? 'mutedForeground' : 'primary'
              }
            />
          </View>
          <ScrollView
            style={{
              backgroundColor: colors.background,
              borderRadius: radius['2xl'],
              flexGrow: 0,
            }}
            contentContainerStyle={{ padding: space(4) }}
          >
            <Text
              selectable
              style={{
                ...textSizes.sm,
                fontFamily:
                  selection.cell.kind === 'text' ? fonts.regular : fonts.mono,
              }}
              tone={
                selection.cell.kind === 'null'
                  ? 'mutedForeground'
                  : 'foreground'
              }
            >
              {selection.cell.text}
            </Text>
          </ScrollView>
          <View
            style={{ flexDirection: 'row', gap: space(3), marginTop: 'auto' }}
          >
            <View style={{ flex: 1 }}>
              <GlassButton
                disabled={selection.cell.kind === 'null'}
                label="Share"
                onPress={() => {
                  void Share.share({ message: selection.cell.text })
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <GlassButton label="Done" onPress={onClose} prominent />
            </View>
          </View>
        </View>
      ) : null}
    </Modal>
  )
}
