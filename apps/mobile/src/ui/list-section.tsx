import type { ReactElement, ReactNode } from 'react'
import { SectionList, StyleSheet, View } from 'react-native'
import type { RefreshControlProps } from 'react-native'

import { Text } from './text'
import { radius, space, useTheme } from './theme'

const SectionTitle = ({ title }: { title: string }) => (
  <Text
    accessibilityRole="header"
    size="xs"
    style={{ paddingHorizontal: space(4) }}
    tone="mutedForeground"
    weight="medium"
  >
    {title}
  </Text>
)

const SectionFooter = ({ footer }: { footer: string }) => (
  <Text
    size="xs"
    style={{ paddingHorizontal: space(4) }}
    tone="mutedForeground"
  >
    {footer}
  </Text>
)

interface ListSectionProps {
  children: ReactNode
  footer?: string
  title?: string
}

export const ListSection = ({ children, footer, title }: ListSectionProps) => {
  const { colors } = useTheme()

  return (
    <View style={{ gap: space(2) }}>
      {title ? <SectionTitle title={title} /> : null}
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
      {footer ? <SectionFooter footer={footer} /> : null}
    </View>
  )
}

interface GroupedSection<T> {
  data: T[]
  footer?: string
  key: string
  title?: string
}

interface GroupedListProps<T> {
  empty: ReactElement
  header: ReactElement
  keyExtractor: (item: T) => string
  paddingBottom?: number
  refreshControl?: ReactElement<RefreshControlProps>
  renderRow: (item: T, separated: boolean) => ReactElement
  sections: GroupedSection<T>[]
}

// WARN(engine): Each row draws its own slice of the card, so a long list mounts only what is on screen; keep it in step with `ListSection`.
export const GroupedList = <T,>({
  empty,
  header,
  keyExtractor,
  paddingBottom = space(4),
  refreshControl,
  renderRow,
  sections,
}: GroupedListProps<T>) => {
  const { colors } = useTheme()
  const corner = radius['2xl']
  const hairline = StyleSheet.hairlineWidth

  return (
    <SectionList
      contentContainerStyle={{ flexGrow: 1, padding: space(4), paddingBottom }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="on-drag"
      keyExtractor={keyExtractor}
      ListEmptyComponent={empty}
      ListHeaderComponent={
        // WARN(engine): The empty trailing view takes the gap only when the header renders something, so an empty header adds no space.
        <View style={{ gap: space(4) }}>
          {header}
          <View />
        </View>
      }
      refreshControl={refreshControl}
      renderItem={({ index, item, section }) => {
        const first = index === 0
        const last = index === section.data.length - 1
        return (
          <View
            style={{
              backgroundColor: colors.background,
              borderBottomLeftRadius: last ? corner : 0,
              borderBottomRightRadius: last ? corner : 0,
              borderBottomWidth: last ? hairline : 0,
              borderColor: colors.border,
              borderLeftWidth: hairline,
              borderRightWidth: hairline,
              borderTopLeftRadius: first ? corner : 0,
              borderTopRightRadius: first ? corner : 0,
              borderTopWidth: first ? hairline : 0,
              overflow: 'hidden',
            }}
          >
            {renderRow(item, !last)}
          </View>
        )
      }}
      renderSectionFooter={({ section }) => (
        <View style={{ paddingBottom: space(5), paddingTop: space(2) }}>
          {section.footer ? <SectionFooter footer={section.footer} /> : null}
        </View>
      )}
      renderSectionHeader={({ section }) =>
        section.title ? (
          <View style={{ paddingBottom: space(2) }}>
            <SectionTitle title={section.title} />
          </View>
        ) : null
      }
      sections={sections}
      stickySectionHeadersEnabled={false}
      style={{ backgroundColor: colors.body }}
    />
  )
}
