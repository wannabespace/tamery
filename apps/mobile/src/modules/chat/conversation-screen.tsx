import { textFromMessage } from '@tamery/ai/message'
import { getChatBlock, isChatBlockError } from '@tamery/chat/access'
import { router, Stack, useLocalSearchParams, useNavigation } from 'expo-router'
import { Suspense, useEffect, useRef } from 'react'
import { FlatList, View } from 'react-native'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'

import { GlassButton } from '~/ui/glass-button'
import { GlassIconButton } from '~/ui/glass-icon-button'
import { Pinwheel } from '~/ui/logo'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { ChatBlocked } from './chat-blocked'
import { Composer } from './composer'
import { MessageView } from './message-view'
import { useChatAccess } from './use-chat-access'
import { useChatSession } from './use-chat-session'

const NEAR_BOTTOM = 160

const HeaderButtons = () => {
  const { id: chatId } = useLocalSearchParams<{ id: string }>()
  return (
    <View style={{ flexDirection: 'row', gap: space(2) }}>
      <GlassIconButton
        icon="slider.horizontal.3"
        label="Model and approvals"
        onPress={() => router.push('/chat/model')}
      />
      <GlassIconButton
        icon="dollarsign.circle"
        label="Usage"
        onPress={() =>
          router.push({ params: { chatId }, pathname: '/chat/usage' })
        }
      />
    </View>
  )
}

const renderHeaderButtons = () => <HeaderButtons />

const Conversation = ({
  chatId,
  prompt,
  resourceId,
}: {
  chatId: string
  prompt?: string
  resourceId: string
}) => {
  const navigation = useNavigation<{
    setParams: (params: { prompt: undefined }) => void
  }>()
  const session = useChatSession({ chatId, connectionResourceId: resourceId })
  const { block, providers } = useChatAccess()
  const list = useRef<FlatList>(null)
  const isNearBottom = useRef(true)
  const sentPrompt = useRef(false)
  const { messages } = session

  useEffect(() => {
    if (prompt && !sentPrompt.current) {
      sentPrompt.current = true
      navigation.setParams({ prompt: undefined })
      void session.send(prompt)
    }
  }, [navigation, prompt, session])

  const onScroll = ({
    nativeEvent,
  }: NativeSyntheticEvent<NativeScrollEvent>) => {
    isNearBottom.current =
      nativeEvent.contentSize.height -
        nativeEvent.contentOffset.y -
        nativeEvent.layoutMeasurement.height <
      NEAR_BOTTOM
  }

  const first = messages.at(0)
  const title = session.chat?.title || (first ? textFromMessage(first) : '')
  const { error, pendingCalls } = session
  const shownBlock =
    block ?? (error && isChatBlockError(error) ? getChatBlock(providers) : null)

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: renderHeaderButtons,
          title: title || 'New chat',
        }}
      />
      <FlatList
        contentContainerStyle={{
          gap: space(4),
          padding: space(4),
          paddingBottom: space(32),
        }}
        contentInsetAdjustmentBehavior="automatic"
        data={messages}
        keyboardDismissMode="interactive"
        keyExtractor={({ id }) => id}
        ListFooterComponent={
          <View style={{ gap: space(3) }}>
            {session.isWorking && messages.at(-1)?.role === 'user' ? (
              <View style={{ alignSelf: 'flex-start' }}>
                <Pinwheel size={20} />
              </View>
            ) : null}
            {pendingCalls.reasons.length > 0 ? (
              <View style={{ gap: space(2) }}>
                {pendingCalls.reasons.map((reason) => (
                  <Text key={reason} size="sm" tone="warning">
                    {reason}
                  </Text>
                ))}
                <GlassButton
                  label="Try again"
                  onPress={() => pendingCalls.retry()}
                />
              </View>
            ) : null}
            {shownBlock ? <ChatBlocked block={shownBlock} /> : null}
            {error && !shownBlock ? (
              <View style={{ gap: space(2) }}>
                <Text size="sm" tone="destructive">
                  Tamery couldn’t get an answer. Try again in a moment.
                </Text>
                <GlassButton
                  label="Try again"
                  onPress={() => {
                    session.clearError()
                    session.retry()
                  }}
                />
              </View>
            ) : null}
            {session.pausedBy && !session.isWorking ? (
              <GlassButton
                label={
                  session.pausedBy === 'limit'
                    ? 'Continue (this answer hit its limit)'
                    : 'Continue'
                }
                onPress={() => session.resume()}
              />
            ) : null}
          </View>
        }
        onContentSizeChange={() => {
          if (isNearBottom.current) {
            list.current?.scrollToEnd({ animated: true })
          }
        }}
        onScroll={onScroll}
        ref={list}
        renderItem={({ index, item }) => (
          <MessageView
            decide={session.decide}
            isLast={index === messages.length - 1}
            isWorking={session.isWorking}
            message={item}
          />
        )}
        scrollEventThrottle={64}
      />
      <Composer
        disabled={!!shownBlock}
        isWorking={session.isWorking}
        onSend={(text) => {
          void session.send(text)
        }}
        onStop={() => session.stop()}
        placeholder={shownBlock ? 'Chat is unavailable' : 'Ask Tamery'}
      />
    </>
  )
}

export const ConversationScreen = () => {
  const { id, prompt, resourceId } = useLocalSearchParams<{
    id: string
    prompt?: string
    resourceId: string
  }>()

  return (
    <Suspense fallback={<View style={{ flex: 1 }} />}>
      <Conversation chatId={id} prompt={prompt} resourceId={resourceId} />
    </Suspense>
  )
}
