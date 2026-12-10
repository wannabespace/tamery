import type { ChatTools } from '@tamery/ai/tools'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'

import { capture } from '~/core/chat/capture'
import { GlassButton } from '~/ui/glass-button'
import { Icon } from '~/ui/icon'
import { Text } from '~/ui/text'
import {
  fonts,
  maxFontScale,
  radius,
  space,
  textSizes,
  useTheme,
} from '~/ui/theme'

import { ToolCard } from './tool-card'

type Questions = ChatTools['ask_user']['input']['questions']
type Output = ChatTools['ask_user']['output']

export const AskUser = ({
  answer,
  questions,
  toolCallId,
}: {
  answer: (data: { output: Output; toolCallId: string }) => Promise<unknown>
  questions: Questions
  toolCallId: string
}) => {
  const { colors } = useTheme()
  const { isPending, mutate } = useMutation({ mutationFn: answer })
  const [chosen, setChosen] = useState<string[][]>(() =>
    questions.map(() => [])
  )
  const [own, setOwn] = useState<string[]>(() => questions.map(() => ''))

  const answers = questions.map((question, index) => ({
    answer: [...(chosen[index] ?? []), own[index]?.trim() ?? ''].filter(
      Boolean
    ),
    question: question.question,
  }))
  const isComplete = answers.every(({ answer: given }) => given.length > 0)

  const toggle = (index: number, label: string, multiple: boolean) =>
    setChosen((current) =>
      current.map((labels, labelIndex) => {
        if (labelIndex !== index) {
          return labels
        }
        if (labels.includes(label)) {
          return labels.filter((other) => other !== label)
        }
        return multiple ? [...labels, label] : [label]
      })
    )

  return (
    <ToolCard
      icon="questionmark.bubble"
      title={
        questions.length === 1
          ? 'A question for you'
          : `${questions.length} questions for you`
      }
    >
      {questions.map((question, index) => (
        <View key={index} style={{ gap: space(2) }}>
          <Text weight="semibold">{question.question}</Text>
          {question.description ? (
            <Text size="sm" tone="mutedForeground">
              {question.description}
            </Text>
          ) : null}
          <View
            style={{
              borderColor: colors.border,
              borderRadius: radius.xl,
              borderWidth: StyleSheet.hairlineWidth,
              overflow: 'hidden',
            }}
          >
            {question.options.map((option, optionIndex) => {
              const selected = !!chosen[index]?.includes(option.label)
              return (
                <Pressable
                  accessibilityRole={question.multiple ? 'checkbox' : 'radio'}
                  accessibilityState={{ checked: selected }}
                  key={option.label}
                  onPress={() =>
                    toggle(index, option.label, !!question.multiple)
                  }
                  style={({ pressed }) => ({
                    alignItems: 'center',
                    backgroundColor: pressed ? colors.accent : undefined,
                    borderTopColor: colors.border,
                    borderTopWidth:
                      optionIndex === 0 ? 0 : StyleSheet.hairlineWidth,
                    flexDirection: 'row',
                    gap: space(3),
                    minHeight: 44,
                    paddingHorizontal: space(3),
                    paddingVertical: space(2.5),
                  })}
                >
                  <View style={{ flex: 1 }}>
                    <Text size="sm">{option.label}</Text>
                    {option.description ? (
                      <Text size="xs" tone="mutedForeground">
                        {option.description}
                      </Text>
                    ) : null}
                  </View>
                  {selected ? (
                    <Icon name="checkmark" size={15} tone="primary" />
                  ) : null}
                </Pressable>
              )
            })}
            <TextInput
              maxFontSizeMultiplier={maxFontScale.body}
              onChangeText={(text) =>
                setOwn((current) =>
                  current.map((value, ownIndex) =>
                    ownIndex === index ? text : value
                  )
                )
              }
              placeholder="Or write your own"
              placeholderTextColor={colors.mutedForeground}
              style={{
                ...textSizes.sm,
                borderTopColor: colors.border,
                borderTopWidth: StyleSheet.hairlineWidth,
                color: colors.foreground,
                fontFamily: fonts.regular,
                minHeight: 44,
                paddingHorizontal: space(3),
                paddingVertical: space(2.5),
              }}
              value={own[index]}
            />
          </View>
        </View>
      ))}
      <GlassButton
        disabled={!isComplete}
        label="Answer"
        loading={isPending}
        onPress={() => {
          capture('ai_chat_questions_answered', {
            own: own.filter((value) => value.trim()).length,
            questions: questions.length,
          })
          mutate({ output: { answers }, toolCallId })
        }}
        prominent
      />
    </ToolCard>
  )
}
