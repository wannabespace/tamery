import { formatDeviceLabel } from '@tamery/shared/device-label'
import { Schema } from 'effect'

import { locateIp } from '~/lib/geo-ip'
import { SignInChallenges } from '~/modules/machines/sign-in-challenge'
import { authMiddleware, orpc } from '~/orpc'

export const device = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ codeChallenge: Schema.String }))
  .effect(function* deviceHandler({ input }) {
    const challenges = yield* SignInChallenges
    const found = yield* challenges.getDevice(input.codeChallenge)

    return (
      found && {
        label: found.userAgent ? formatDeviceLabel(found.userAgent) : null,
        location: found.ipAddress ? locateIp(found.ipAddress) : null,
      }
    )
  })
