import { View } from 'react-native'

import { FadeUp } from '~/ui/fade-up'
import { Glass } from '~/ui/glass'
import { GlassButton } from '~/ui/glass-button'
import { Icon } from '~/ui/icon'
import { Screen } from '~/ui/screen'
import { Text } from '~/ui/text'
import { space, useTheme } from '~/ui/theme'

import { useSession } from './use-session'
import { useSignIn } from './use-sign-in'

export const SignInScreen = () => {
  const { colors } = useTheme()
  const session = useSession()
  const { error, isPending, signIn } = useSignIn()
  const notice = session.status === 'signedOut' ? session.notice : null

  return (
    <Screen scrollEnabled={false}>
      <FadeUp
        style={{
          alignItems: 'center',
          flex: 1,
          gap: space(2),
          justifyContent: 'center',
          padding: space(8),
        }}
      >
        <View
          style={{
            alignItems: 'center',
            backgroundImage: `radial-gradient(circle closest-side, ${colors.primary}40, transparent)`,
            height: 240,
            justifyContent: 'center',
            marginBottom: space(2),
            width: 240,
          }}
        >
          <Glass
            radius="4xl"
            style={{
              alignItems: 'center',
              height: 96,
              justifyContent: 'center',
              width: 96,
            }}
          >
            <Icon name="cylinder.split.1x2" size={42} tone="primary" />
          </Glass>
        </View>
        <Text size="2xl" style={{ textAlign: 'center' }} weight="semibold">
          Tamery
        </Text>
        <Text
          size="base"
          style={{ maxWidth: 300, textAlign: 'center' }}
          tone="mutedForeground"
        >
          Your databases and your AI agent, in your pocket.
        </Text>
        <View
          style={{ alignSelf: 'stretch', gap: space(3), marginTop: space(8) }}
        >
          <GlassButton
            label="Continue"
            loading={isPending}
            onPress={signIn}
            prominent
          />
          {(error ?? notice) ? (
            <Text size="sm" style={{ textAlign: 'center' }} tone="destructive">
              {error ?? notice}
            </Text>
          ) : null}
        </View>
      </FadeUp>
    </Screen>
  )
}
