import { MachinesRpcs } from '@tamery/api-contract/machines'
import { formatDeviceLabel } from '@tamery/shared/auth/device-label'
import { Effect } from 'effect'

import { locateIp } from '~/platform/geo-ip'

import { SignInChallenges } from '../sign-in-challenge'

export const getSignInDeviceHandler = MachinesRpcs.toLayerHandler(
  'GetSignInDevice',
  Effect.gen(function* makeGetSignInDevice() {
    const challenges = yield* SignInChallenges
    return ({ codeChallenge }) =>
      challenges.getDevice(codeChallenge).pipe(
        Effect.map(
          (found) =>
            found && {
              label: found.userAgent
                ? formatDeviceLabel(found.userAgent)
                : null,
              location: found.ipAddress ? locateIp(found.ipAddress) : null,
            }
        )
      )
  })
)
