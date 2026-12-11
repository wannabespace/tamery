import { Effect } from 'effect'
import { Alert } from 'react-native'

import { posthog } from '~/core/analytics/posthog'

/** WARN(security): Over the link only the user can tell the machine showed this code, so a relay that swapped the key and answers as the machine is caught here. */
export const confirmPairingCode = ({
  code,
  name,
}: {
  code: string
  name: string
}) =>
  Effect.callback<boolean>((resume) => {
    const answer = (matched: boolean) => () => {
      void posthog.capture('machine_pairing_code_answered', { matched })
      resume(Effect.succeed(matched))
    }
    Alert.alert(
      `Did ${name} show ${code}?`,
      'Connect only if that computer showed this code when you allowed this iPhone there. Another code, or none, means someone may be between them.',
      [
        { onPress: answer(false), style: 'cancel', text: 'Don’t Connect' },
        { onPress: answer(true), text: 'It Showed This Code' },
      ],
      { cancelable: false }
    )
  })
