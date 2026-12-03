import {
  shareAccessErrors,
  shareToken,
  shareUnlockErrors,
} from '@tamery/shared/share'
import { Effect, Schema } from 'effect'
import { z } from 'zod'

import { ShareAccess } from '~/modules/shares/access'
import { Shares } from '~/modules/shares/shares'
import { orpc } from '~/orpc'

import { proxySecretMiddleware } from './proxy-secret'

export const shares = {
  report: orpc
    .use(proxySecretMiddleware)
    .input(
      Schema.Struct({
        failing: Schema.Boolean,
        id: Schema.String.check(Schema.isUUID()),
      })
    )
    .effect(function* reportHandler({ input }) {
      const service = yield* Shares
      yield* service.setFailing(input.id, input.failing)
    }),
  resolve: orpc
    .use(proxySecretMiddleware)
    .input(
      z.object({
        id: z.uuid(),
        token: shareToken.nullable(),
        unlock: z
          .object({ client: z.string(), password: z.string().min(1) })
          .nullable(),
      })
    )
    .errors({ ...shareAccessErrors, ...shareUnlockErrors })
    .effect(function* resolveHandler({ input }) {
      return yield* Effect.andThen(ShareAccess, (access) =>
        access.resolve(input)
      )
    }),
}
