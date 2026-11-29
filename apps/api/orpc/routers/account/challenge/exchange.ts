import { challenge } from '@tamery/shared/challenge'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { type } from 'arktype'
import { makeSignature } from 'better-auth/crypto'

import { auth, sendNewSignInEmail } from '~/lib/auth'
import { orpc } from '~/orpc'

import { challengeDeviceRedis, codeChallengeRedis } from './code-challenge'

export const exchange = orpc
  .input(
    type({
      codeChallenge: 'string',
      verifier: 'string',
    })
  )
  .errors({
    FORBIDDEN: {
      message: "We couldn't authenticate you. Please try signing in again.",
    },
    NOT_ACCEPTABLE: {
      message: "We couldn't authenticate you. Please try signing in again.",
    },
  })
  .handler(async ({ errors, input, context: { headers } }) => {
    if (challenge.generateCode(input.verifier) !== input.codeChallenge) {
      throw errors.NOT_ACCEPTABLE()
    }

    const data = await codeChallengeRedis.get(input.codeChallenge)

    if (!data) {
      throw errors.FORBIDDEN()
    }

    const context = await auth.$context
    // oxlint-disable-next-line tamery/no-comments
    // Outside a better-auth endpoint createSession sees no request headers; the new-sign-in email reads the device from these.
    const session = await context.internalAdapter.createSession(
      data.userId,
      false,
      {
        ipAddress: headers.get(CLIENT_IP_HEADER),
        userAgent: headers.get('User-Agent'),
      }
    )
    await Promise.all([
      codeChallengeRedis.delete(input.codeChallenge),
      challengeDeviceRedis.delete(input.codeChallenge),
      sendNewSignInEmail({ ...session, newUser: data.newUser }),
    ])
    return {
      newUser: data.newUser,
      token: `${session.token}.${await makeSignature(session.token, context.secret)}`,
    }
  })
