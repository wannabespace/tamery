import { View } from 'react-native'

import { restoreSession } from '~/core/auth/restore-session'
import { sessionStore } from '~/core/auth/session'
import { runtime } from '~/core/runtime'
import { EmptyState } from '~/ui/empty-state'
import { GlassButton } from '~/ui/glass-button'
import { Screen } from '~/ui/screen'
import { space } from '~/ui/theme'

export const SessionFailed = ({ message }: { message: string }) => (
  <Screen scrollEnabled={false}>
    <EmptyState
      description={message}
      icon="wifi.exclamationmark"
      title="Can't open Tamery"
    />
    <View style={{ padding: space(8), paddingTop: 0 }}>
      <GlassButton
        label="Try again"
        onPress={() => {
          sessionStore.set({ status: 'loading' })
          void runtime.runPromise(restoreSession)
        }}
      />
    </View>
  </Screen>
)
