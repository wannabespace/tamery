import { shareSaveInput } from '@tamery/shared/share'
import { FREE_SHARE_LIMIT_MESSAGE } from '@tamery/shared/usage'
import { Effect } from 'effect'

import { orpc, permissionsMiddleware } from '~/orpc'

import { Shares } from '../../shares'

export const save = orpc
  .use(permissionsMiddleware)
  .input(shareSaveInput)
  .errors({
    FORBIDDEN: { message: FREE_SHARE_LIMIT_MESSAGE },
    NOT_FOUND: { message: 'This share or its connection no longer exists.' },
    NOT_SYNCED: {
      message: 'Only a connection synced with Full can be shared.',
    },
    READ_ONLY: {
      message: 'Only editors can share this workspace’s tables.',
      status: 403,
    },
  })
  .effect(function* saveHandler({ context, input }) {
    return yield* Effect.andThen(Shares, (shares) =>
      shares.save(context.user.id, input)
    )
  })
