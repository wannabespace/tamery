import * as WebBrowser from 'expo-web-browser'
import type { Token, Tokens } from 'marked'
import { lexer } from 'marked'
import { Fragment } from 'react'
import { Text as NativeText, ScrollView, StyleSheet, View } from 'react-native'

import { Text } from '~/ui/text'
import { fonts, radius, space, useTheme } from '~/ui/theme'

// WARN(security): Model text carries untrusted data: a `tamery://`, `tel:` or another app's link would act for the user, so only web links open.
const WEB_LINK = /^https:\/\//iu

const HEADING_SIZES: Record<number, 'lg' | 'xl'> = { 1: 'xl', 2: 'lg' }

// WARN(engine): Inline runs nest a bare `Text`, never the kit's: it sets size, weight and colour, which would override the bold, heading or link around it.
const Inline = ({ tokens }: { tokens: Token[] }) => {
  const { colors } = useTheme()

  return tokens.map((token, index) => {
    switch (token.type) {
      case 'strong': {
        return (
          <NativeText key={index} style={{ fontFamily: fonts.semibold }}>
            <Inline tokens={(token as Tokens.Strong).tokens} />
          </NativeText>
        )
      }
      case 'em': {
        return (
          <NativeText key={index} style={{ fontStyle: 'italic' }}>
            <Inline tokens={(token as Tokens.Em).tokens} />
          </NativeText>
        )
      }
      case 'del': {
        return (
          <NativeText
            key={index}
            style={{ textDecorationLine: 'line-through' }}
          >
            <Inline tokens={(token as Tokens.Del).tokens} />
          </NativeText>
        )
      }
      case 'codespan': {
        return (
          <NativeText
            key={index}
            style={{ backgroundColor: colors.accent, fontFamily: fonts.mono }}
          >
            {(token as Tokens.Codespan).text}
          </NativeText>
        )
      }
      case 'link': {
        const link = token as Tokens.Link
        if (!WEB_LINK.test(link.href)) {
          return <Inline key={index} tokens={link.tokens} />
        }
        return (
          <NativeText
            accessibilityRole="link"
            key={index}
            onPress={() => {
              void WebBrowser.openBrowserAsync(link.href)
            }}
            style={{ color: colors.primary }}
          >
            <Inline tokens={link.tokens} />
          </NativeText>
        )
      }
      case 'br': {
        return <Fragment key={index}>{'\n'}</Fragment>
      }
      case 'text':
      case 'escape': {
        const text = token as Tokens.Text
        return text.tokens ? (
          <Inline key={index} tokens={text.tokens} />
        ) : (
          <Fragment key={index}>{text.text}</Fragment>
        )
      }
      default: {
        return <Fragment key={index}>{token.raw}</Fragment>
      }
    }
  })
}

const CodeBlock = ({ text }: { text: string }) => {
  const { colors } = useTheme()

  return (
    <ScrollView
      horizontal
      style={{
        backgroundColor: colors.background,
        borderColor: colors.border,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        flexGrow: 0,
      }}
    >
      <Text
        selectable
        size="xs"
        style={{ fontFamily: fonts.mono, padding: space(3) }}
      >
        {text}
      </Text>
    </ScrollView>
  )
}

const Table = ({ token }: { token: Tokens.Table }) => {
  const { colors } = useTheme()
  const rows = [token.header, ...token.rows]

  return (
    <ScrollView
      horizontal
      style={{
        borderColor: colors.border,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        flexGrow: 0,
      }}
    >
      <View>
        {rows.map((row, rowIndex) => (
          <View
            key={rowIndex}
            style={{
              borderTopColor: colors.border,
              borderTopWidth: rowIndex === 0 ? 0 : StyleSheet.hairlineWidth,
              flexDirection: 'row',
            }}
          >
            {row.map((cell, cellIndex) => (
              <View
                key={cellIndex}
                style={{
                  minWidth: 96,
                  paddingHorizontal: space(3),
                  paddingVertical: space(2),
                }}
              >
                <Text
                  size="xs"
                  tone={rowIndex === 0 ? 'mutedForeground' : 'foreground'}
                  weight={rowIndex === 0 ? 'medium' : 'regular'}
                >
                  <Inline tokens={cell.tokens} />
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  )
}

const Block = ({ token }: { token: Token }) => {
  const { colors } = useTheme()

  switch (token.type) {
    case 'paragraph':
    case 'text': {
      const { tokens } = token as Tokens.Paragraph
      return (
        <Text selectable style={{ lineHeight: 24 }}>
          <Inline tokens={tokens ?? []} />
        </Text>
      )
    }
    case 'heading': {
      const { depth, tokens } = token as Tokens.Heading
      return (
        <Text
          selectable
          size={HEADING_SIZES[depth] ?? 'base'}
          weight="semibold"
        >
          <Inline tokens={tokens} />
        </Text>
      )
    }
    case 'code': {
      return <CodeBlock text={(token as Tokens.Code).text} />
    }
    case 'list': {
      const list = token as Tokens.List
      return (
        <View style={{ gap: space(1.5) }}>
          {list.items.map((item, index) => (
            <View key={index} style={{ flexDirection: 'row', gap: space(2) }}>
              <Text tone="mutedForeground">
                {list.ordered ? `${Number(list.start || 1) + index}.` : '•'}
              </Text>
              <View style={{ flex: 1, gap: space(1.5) }}>
                {item.tokens.map((child, childIndex) => (
                  <Block key={childIndex} token={child} />
                ))}
              </View>
            </View>
          ))}
        </View>
      )
    }
    case 'blockquote': {
      return (
        <View
          style={{
            borderLeftColor: colors.border,
            borderLeftWidth: 3,
            gap: space(2),
            paddingLeft: space(3),
          }}
        >
          {(token as Tokens.Blockquote).tokens.map((child, index) => (
            <Block key={index} token={child} />
          ))}
        </View>
      )
    }
    case 'table': {
      return <Table token={token as Tokens.Table} />
    }
    case 'hr': {
      return <View style={{ backgroundColor: colors.border, height: 1 }} />
    }
    case 'space': {
      return null
    }
    default: {
      return (
        <Text selectable style={{ fontFamily: fonts.regular }}>
          {token.raw}
        </Text>
      )
    }
  }
}

export const Markdown = ({ text }: { text: string }) => (
  <View style={{ gap: space(3) }}>
    {lexer(text).map((token, index) => (
      <Block key={index} token={token} />
    ))}
  </View>
)
