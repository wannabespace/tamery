import { formatDeviceLabel } from '@tamery/shared/device-label'
import { Effect } from 'effect'

import { locateIp } from '~/lib/geo-ip'

import type { ChallengePayload } from '../../../rpcs'
import { SignInChallenges } from '../../../sign-in-challenge'

export const device = Effect.fn('account.challenge.device')(function* device(
  input: typeof ChallengePayload.Type
) {
  const challenges = yield* SignInChallenges
  const found = yield* challenges.getDevice(input.codeChallenge)

  return (
    found && {
      label: found.userAgent ? formatDeviceLabel(found.userAgent) : null,
      location: found.ipAddress ? locateIp(found.ipAddress) : null,
    }
  )
})
