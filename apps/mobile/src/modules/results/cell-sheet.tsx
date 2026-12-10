import { useEffect } from 'react'
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  useAnimatedValue,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { Cell } from '~/core/browse/cell'
import { GlassButton } from '~/ui/glass-button'
import { Text } from '~/ui/text'
import { fonts, motion, radius, space, textSizes, useTheme } from '~/ui/theme'

export interface CellSelection {
  cell: Cell
  column: string
}

interface CellSheetProps {
  onClose: () => void
  selection: CellSelection
}

const KIND_LABELS = {
  binary: 'Binary',
  json: 'JSON',
  null: 'NULL',
  text: 'Text',
}

const ENTER = 320
const EXIT = 220
const DISMISS_DISTANCE = 80
const DISMISS_VELOCITY = 0.8

export const CellSheet = ({ onClose, selection }: CellSheetProps) => {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const offset = useAnimatedValue(height)
  const scrim = offset.interpolate({
    extrapolate: 'clamp',
    inputRange: [0, height / 2],
    outputRange: [0.32, 0],
  })

  const close = () => {
    Animated.timing(offset, {
      duration: EXIT,
      easing: motion.out,
      toValue: height,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        onClose()
      }
    })
  }

  useEffect(() => {
    Animated.timing(offset, {
      duration: ENTER,
      easing: motion.easing,
      toValue: 0,
      useNativeDriver: true,
    }).start()
  }, [offset])

  const drag = PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dy }) => Math.abs(dy) > 4,
    onPanResponderGrant: () => offset.stopAnimation(),
    onPanResponderMove: (_, { dy }) => offset.setValue(Math.max(0, dy)),
    onPanResponderRelease: (_, { dy, vy }) => {
      if (dy > DISMISS_DISTANCE || vy > DISMISS_VELOCITY) {
        close()
        return
      }
      Animated.spring(offset, {
        damping: 24,
        stiffness: 260,
        toValue: 0,
        useNativeDriver: true,
      }).start()
    },
  })
  const { cell, column } = selection
  const isNull = cell.kind === 'null'

  return (
    <Modal
      animationType="none"
      onRequestClose={close}
      statusBarTranslucent
      transparent
      visible
    >
      <Animated.View
        style={{ backgroundColor: '#000', flex: 1, opacity: scrim }}
      >
        <Pressable
          accessibilityLabel="Close"
          onPress={close}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <Animated.View
        style={{
          backgroundColor: colors.background,
          borderTopLeftRadius: radius['4xl'],
          borderTopRightRadius: radius['4xl'],
          bottom: 0,
          gap: space(4),
          left: 0,
          paddingBottom: Math.max(insets.bottom, space(4)),
          paddingHorizontal: space(5),
          paddingTop: space(3),
          position: 'absolute',
          right: 0,
          transform: [{ translateY: offset }],
        }}
      >
        <View
          {...drag.panHandlers}
          collapsable={false}
          style={{ gap: space(4) }}
        >
          <View
            style={{
              alignSelf: 'center',
              backgroundColor: colors.mutedForeground,
              borderRadius: 3,
              height: 5,
              opacity: 0.4,
              width: 36,
            }}
          />
          <View
            style={{
              alignItems: 'baseline',
              flexDirection: 'row',
              gap: space(3),
            }}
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
        </View>
        <ScrollView
          contentContainerStyle={{ padding: space(4) }}
          style={{
            backgroundColor: colors.body,
            borderRadius: radius.xl,
            flexGrow: 0,
            maxHeight: height * 0.5,
          }}
        >
          <Text
            selectable
            style={{
              ...textSizes.sm,
              fontFamily: cell.kind === 'text' ? fonts.regular : fonts.mono,
            }}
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
      </Animated.View>
    </Modal>
  )
}
